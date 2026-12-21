import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAuth, requireWriteAccess, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import {
  ensureKakaoPlaceAvailable,
  isKakaoPlaceUniqueViolation,
  StorePlaceConflictError,
} from "@/lib/store-place"
import { storeDeletionSchema } from "@/lib/store-deletion"

const storeInclude = {
  storeItems: true,
  assignedUser: { select: { id: true, name: true } },
}

const storeItemSchema = z.object({
  name: z.string().min(1, "품목명을 입력해주세요"),
  amount: z.number().int().min(0, "금액은 0 이상이어야 합니다"),
  quantity: z.number().int().min(0, "수량은 0 이상이어야 합니다"),
})

const updateStoreSchema = z
  .object({
    name: z.string().min(1, "매장명을 입력해주세요").optional(),
    address: z.string().min(1, "주소를 입력해주세요").optional(),
    managerName: z.string().nullable().optional(),
    PaymentType: z.enum(["CASH", "ACCOUNT", "CARD"]).optional(),
    kakaoPlaceId: z.string().nullable().optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    items: z.array(storeItemSchema).optional(),
    assignedUserId: z.string().nullable().optional(),
    receiptType: z.enum(["NONE", "SIMPLE_RECEIPT", "TRANSACTION_STATEMENT"]).optional(),
    note: z.string().nullable().optional(),
  })
  .refine(
    (data) => {
      if (!data.PaymentType) return true
      return data.PaymentType !== "ACCOUNT" || !!data.managerName?.trim()
    },
    {
      message: "계좌이체 결제 시 입금자를 입력해주세요",
      path: ["managerName"],
    },
  )

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAuth()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { id } = await params

    const store = await prisma.store.findFirst({
      where: { id, isDeleted: false },
      include: storeInclude,
    })

    if (!store) {
      return ApiErrors.notFound("매장을 찾을 수 없습니다")
    }

    return apiSuccess(store)
  } catch (error) {
    console.error("[/api/stores/[id]] GET error:", error)
    return ApiErrors.internalError("매장 정보를 불러오지 못했습니다")
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { id } = await params
    const body = await request.json()
    const parseResult = updateStoreSchema.safeParse(body)

    if (!parseResult.success) {
      const firstError = parseResult.error.issues[0]
      return ApiErrors.validationError(firstError.message, [
        { field: firstError.path.join("."), message: firstError.message },
      ])
    }

    const existing = await prisma.store.findFirst({
      where: { id, isDeleted: false },
    })
    if (!existing) {
      return ApiErrors.notFound("매장을 찾을 수 없습니다")
    }

    const { items, ...storeData } = parseResult.data

    const store = await prisma.$transaction(async (tx) => {
      // 카카오 장소 연결을 새로 바꾸는 경우에만 중복 확인 (kakaoPlaceId @unique)
      if (storeData.kakaoPlaceId && storeData.kakaoPlaceId !== existing.kakaoPlaceId) {
        await ensureKakaoPlaceAvailable(tx, storeData.kakaoPlaceId, id)
      }

      const updatedStore = await tx.store.update({
        where: { id },
        data: storeData,
      })

      await tx.workRecord.updateMany({
        where: { storeId: id },
        data: {
          storeNameSnapshot: updatedStore.name,
          storeAddressSnapshot: updatedStore.address,
        },
      })

      if (items !== undefined) {
        await tx.storeItem.deleteMany({
          where: { storeId: id },
        })

        if (items.length > 0) {
          await tx.storeItem.createMany({
            data: items.map((item) => ({
              storeId: id,
              name: item.name,
              amount: item.amount,
              quantity: item.quantity,
            })),
          })
        }
      }

      return tx.store.findFirst({
        where: { id, isDeleted: false },
        include: storeInclude,
      })
    })

    return apiSuccess(store)
  } catch (error) {
    if (error instanceof StorePlaceConflictError) {
      return ApiErrors.alreadyExists(`이미 등록된 매장입니다 (${error.storeName})`)
    }
    if (isKakaoPlaceUniqueViolation(error)) {
      return ApiErrors.alreadyExists("같은 장소로 등록된 매장이 있습니다")
    }
    console.error("[/api/stores/[id]] PUT error:", error)
    return ApiErrors.internalError("매장 수정 중 오류가 발생했습니다")
  }
}

/**
 * DELETE /api/stores/[id] — 매장 삭제 (soft delete + 삭제 이력)
 *
 * body: `{ reason: CLOSED|STORE_REASON|TRANSFERRED|OTHER, detail?: string }` (OTHER면 detail 필수)
 *
 * Store는 `isDeleted`/`deletedAt`만 바꾸고(품목·근무기록·코스 멤버 보존),
 * 같은 트랜잭션에서 `StoreDeletionLog`에 1줄을 추가한다. 삭제 → 복구 → 재삭제도 이력이 따로 남는다.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { id } = await params

    // body가 없거나 JSON이 아니면 사유 미선택으로 본다
    const body: unknown = await request.json().catch(() => null)
    const parseResult = storeDeletionSchema.safeParse(body ?? {})
    if (!parseResult.success) {
      const firstError = parseResult.error.issues[0]
      return ApiErrors.validationError(firstError.message, [
        { field: firstError.path.join("."), message: firstError.message },
      ])
    }
    const { reason, detail } = parseResult.data

    const deleted = await prisma.$transaction(async (tx) => {
      const deletedAt = new Date()
      // 삭제 상태가 아닌 매장만 (동시에 두 번 눌러도 이력이 한 줄만 생기도록 조건부 갱신)
      const result = await tx.store.updateMany({
        where: { id, isDeleted: false },
        data: { isDeleted: true, deletedAt },
      })
      if (result.count === 0) return false

      const store = await tx.store.findUniqueOrThrow({
        where: { id },
        select: { name: true, address: true },
      })

      await tx.storeDeletionLog.create({
        data: {
          storeId: id,
          storeNameSnapshot: store.name,
          storeAddressSnapshot: store.address,
          reason,
          reasonDetail: reason === "OTHER" ? (detail ?? null) : null,
          deletedAt,
          deletedByUserId: authResult.user.id,
        },
      })
      return true
    })

    if (!deleted) {
      return ApiErrors.notFound("매장을 찾을 수 없습니다")
    }

    return apiSuccess({ deleted: true })
  } catch (error) {
    console.error("[/api/stores/[id]] DELETE error:", error)
    return ApiErrors.internalError("매장 삭제 중 오류가 발생했습니다")
  }
}
