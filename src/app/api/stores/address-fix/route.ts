import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireWriteAccess, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import {
  ADDRESS_DETAIL_MAX_LENGTH,
  ADDRESS_FIX_PAGE_SIZE,
  isExactAddress,
  isUnclearAddress,
  joinAddress,
} from "@/lib/store-address"
import { addressFixScope } from "./scope"

/**
 * GET /api/stores/address-fix — 주소에 시·구가 빠진 내 담당 매장 (관리자는 담당자 없는 매장 포함)
 */
export async function GET() {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { user } = authResult
    const stores = await prisma.store.findMany({
      where: addressFixScope(user),
      select: { id: true, name: true, address: true, assignedUserId: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    })

    return apiSuccess({
      stores: stores
        .filter((store) => isUnclearAddress(store.address))
        .map(({ assignedUserId, ...store }) => ({
          ...store,
          isMine: assignedUserId === user.id,
        })),
    })
  } catch (error) {
    console.error("[/api/stores/address-fix] GET error:", error)
    return ApiErrors.internalError("매장 목록을 불러오지 못했습니다")
  }
}

const saveSchema = z.object({
  items: z
    .array(
      z.object({
        storeId: z.string().min(1),
        address: z.string().trim().max(200),
        detail: z.string().trim().max(ADDRESS_DETAIL_MAX_LENGTH, `상세 주소는 ${ADDRESS_DETAIL_MAX_LENGTH}자 이하로 입력해 주세요`),
      }),
    )
    .min(1)
    .max(ADDRESS_FIX_PAGE_SIZE)
    .refine((items) => new Set(items.map((item) => item.storeId)).size === items.length, "같은 매장이 두 번 들어 있습니다"),
})

/**
 * PATCH /api/stores/address-fix — 주소 일괄 저장
 *
 * body: `{ items: [{ storeId, address, detail }] }` (address = 건물번호까지, detail = 층·호수)
 *
 * 하나라도 정확하지 않으면 아무것도 저장하지 않고 400 (`details[].field` = 매장 ID → 화면이 그 매장으로 스크롤).
 * 매장 수정과 같이 근무기록의 주소 스냅샷을 맞추고, 주소가 바뀌므로 기존 장소 연결(좌표)은 해제한다.
 */
export async function PATCH(request: NextRequest) {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  const body: unknown = await request.json().catch(() => null)
  const parsed = saveSchema.safeParse(body)
  if (!parsed.success) {
    return ApiErrors.validationError(parsed.error.issues[0].message)
  }
  const { items } = parsed.data

  try {
    const stores = await prisma.store.findMany({
      where: { AND: [addressFixScope(authResult.user), { id: { in: items.map((item) => item.storeId) } }] },
      select: { id: true, address: true },
    })
    const currentAddresses = new Map(stores.map((store) => [store.id, store.address]))

    const problems = items.flatMap(({ storeId, address }) => {
      const current = currentAddresses.get(storeId)
      if (current === undefined) {
        return [{ field: storeId, message: "담당 매장이 아니거나 삭제된 매장이에요. 새로고침해 주세요." }]
      }
      if (!isUnclearAddress(current)) {
        return [{ field: storeId, message: "이미 주소가 정리된 매장이에요. 새로고침해 주세요." }]
      }
      if (!isExactAddress(address)) {
        return [{ field: storeId, message: "정확한 주소가 아니에요. 주소 검색으로 찾아 주세요." }]
      }
      return []
    })
    if (problems.length > 0) {
      return ApiErrors.validationError(`주소를 확인해야 하는 매장이 ${problems.length}곳 있어요`, problems)
    }

    await prisma.$transaction(
      async (tx) => {
        for (const item of items) {
          const address = joinAddress(item.address, item.detail)
          await tx.store.update({
            where: { id: item.storeId },
            data: { address, kakaoPlaceId: null, latitude: null, longitude: null },
          })
          await tx.workRecord.updateMany({
            where: { storeId: item.storeId },
            data: { storeAddressSnapshot: address },
          })
        }
      },
      // 매장 20곳 + 근무기록 스냅샷 갱신이 기본 제한(5초)을 넘지 않도록 여유를 둔다
      { timeout: 20_000 },
    )

    return apiSuccess({ savedCount: items.length })
  } catch (error) {
    console.error("[/api/stores/address-fix] PATCH error:", error)
    return ApiErrors.internalError("주소를 저장하지 못했습니다")
  }
}
