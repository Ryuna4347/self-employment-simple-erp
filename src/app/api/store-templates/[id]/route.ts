import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAuth, requireAdmin, requireWriteAccess, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"

// 코스 수정 스키마
const updateTemplateSchema = z.object({
  name: z.string().min(1, "코스 이름을 입력해주세요"),
  description: z.string().optional(),
  members: z
    .array(
      z.object({
        storeId: z.string().min(1, "매장 ID가 필요합니다"),
        order: z.number().int().min(0, "순서는 0 이상이어야 합니다"),
      })
    )
    .default([]),
  // 담당자 이전: 현재 담당자와 다른 직원 ID를 보내면 코스를 그 직원에게 이전
  ownerId: z.string().min(1, "이전할 직원 ID가 필요합니다").optional(),
  // 이전 시 코스 내 매장 담당자(기존 코스 담당자 또는 미지정 매장만)도 함께 이전할지 여부
  transferStores: z.boolean().default(false),
})

interface RouteParams {
  params: Promise<{ id: string }>
}

/** 수정 트랜잭션 도중 코스가 삭제된 경우 (트랜잭션 롤백 후 404) */
class TemplateDeletedError extends Error {}

/**
 * GET /api/store-templates/[id]
 * 코스 상세 조회
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const authResult = await requireAuth()
  if (isErrorResponse(authResult)) return authResult

  const { id } = await params

  try {
    // 소프트 삭제된 코스는 없는 코스로 취급
    const template = await prisma.storeTemplate.findUnique({
      where: { id, isDeleted: false },
      include: {
        members: {
          where: { store: { isDeleted: false } },
          orderBy: { order: "asc" },
          include: {
            store: {
              select: {
                id: true,
                name: true,
                address: true,
                PaymentType: true,
                managerName: true,
                assignedUserId: true,
              },
            },
          },
        },
      },
    })

    if (!template) {
      return ApiErrors.notFound("코스을 찾을 수 없습니다")
    }

    return apiSuccess({
      ...template,
      memberCount: template.members.length,
    })
  } catch (error) {
    console.error("코스 상세 조회 오류:", error)
    return ApiErrors.internalError("코스 조회 중 오류가 발생했습니다")
  }
}

/**
 * PUT /api/store-templates/[id]
 * 코스 수정
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  // 쓰기 권한(USER 이상) 코스 수정 가능
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  const { user } = authResult
  const { id } = await params

  try {
    // 기존 코스 확인 (소프트 삭제된 코스는 수정·이전 불가)
    const existingTemplate = await prisma.storeTemplate.findUnique({
      where: { id, isDeleted: false },
    })

    if (!existingTemplate) {
      return ApiErrors.notFound("코스을 찾을 수 없습니다")
    }

    // 본인 코스만 수정 가능 (ADMIN은 전체 허용)
    if (user.role !== "ADMIN" && existingTemplate.userId !== user.id) {
      return ApiErrors.forbidden("본인이 만든 코스만 수정할 수 있습니다")
    }

    const body = await request.json()

    // 입력 검증
    const parseResult = updateTemplateSchema.safeParse(body)
    if (!parseResult.success) {
      const firstError = parseResult.error.issues[0]
      return ApiErrors.validationError(firstError.message, [
        { field: firstError.path.join("."), message: firstError.message },
      ])
    }

    const { name, description, members, ownerId, transferStores } = parseResult.data

    // 현재 담당자와 다른 직원을 지정한 경우만 이전으로 처리 (같으면 무시)
    const newOwnerId = ownerId && ownerId !== existingTemplate.userId ? ownerId : null

    if (newOwnerId) {
      // 이전 대상: 활성 직원(삭제·초대 미완료 제외), 읽기 전용(VIEWER) 제외
      const newOwner = await prisma.user.findFirst({
        where: {
          id: newOwnerId,
          isDeleted: false,
          password: { not: null },
          role: { not: "VIEWER" },
        },
        select: { id: true },
      })

      if (!newOwner) {
        return ApiErrors.validationError("이전할 직원을 찾을 수 없습니다", [
          { field: "ownerId", message: "이전할 직원을 찾을 수 없습니다" },
        ])
      }
    }

    // 트랜잭션으로 코스과 멤버 함께 수정
    let transferredStoreCount = 0
    const template = await prisma.$transaction(async (tx) => {
      // 코스 정보 수정 (이전 시 담당자 변경 포함)
      // 트랜잭션 밖 확인 이후 관리자가 삭제했을 수 있으므로 삭제 여부를 조건에 넣는다.
      // 이 갱신이 행 잠금을 잡으므로 이후 멤버 교체가 끝날 때까지 동시 삭제는 대기한다
      const updated = await tx.storeTemplate.updateMany({
        where: { id, isDeleted: false },
        data: { name, description, ...(newOwnerId && { userId: newOwnerId }) },
      })
      if (updated.count === 0) {
        throw new TemplateDeletedError()
      }

      // 매장 담당자 함께 이전: 기존 코스 담당자 담당이거나 미지정인 활성 매장만 변경
      if (newOwnerId && transferStores && members.length > 0) {
        const result = await tx.store.updateMany({
          where: {
            id: { in: members.map((member) => member.storeId) },
            isDeleted: false,
            OR: [{ assignedUserId: existingTemplate.userId }, { assignedUserId: null }],
          },
          data: { assignedUserId: newOwnerId },
        })
        transferredStoreCount = result.count
      }

      // 기존 멤버 삭제 후 새로 생성
      // 삭제된 매장의 멤버는 조회 화면에 보이지 않아 요청에 포함되지 않는다.
      // 그대로 두어야 매장을 복구했을 때 코스에 다시 나타나므로 지우지 않는다
      // (요청에 들어 있는 매장은 중복 생성되지 않도록 삭제 여부와 무관하게 교체)
      await tx.storeTemplateMember.deleteMany({
        where: {
          templateId: id,
          OR: [
            { store: { isDeleted: false } },
            { storeId: { in: members.map((member) => member.storeId) } },
          ],
        },
      })

      await tx.storeTemplateMember.createMany({
        data: members.map((member) => ({
          templateId: id,
          storeId: member.storeId,
          order: member.order,
        })),
      })

      // 멤버 포함하여 반환
      return tx.storeTemplate.findUnique({
        where: { id },
        include: {
          members: {
            // 보존해 둔 삭제 매장 멤버는 응답에서 제외 (GET과 동일)
            where: { store: { isDeleted: false } },
            orderBy: { order: "asc" },
            include: {
              store: {
                select: {
                  id: true,
                  name: true,
                  address: true,
                  assignedUserId: true,
                },
              },
            },
          },
        },
      })
    })

    return apiSuccess({
      ...template,
      memberCount: template?.members.length ?? 0,
      transferredStoreCount,
    })
  } catch (error) {
    if (error instanceof TemplateDeletedError) {
      return ApiErrors.notFound("코스을 찾을 수 없습니다")
    }
    console.error("코스 수정 오류:", error)
    return ApiErrors.internalError("코스 수정 중 오류가 발생했습니다")
  }
}

/**
 * DELETE /api/store-templates/[id]
 * 코스 삭제 (soft delete)
 *
 * 행을 지우지 않고 `isDeleted`/`deletedAt`/`deletedById`만 기록한다.
 * 멤버(StoreTemplateMember)도 그대로 보존되어 복구(`POST /api/admin/deleted-store-templates/[id]/restore`)
 * 시 삭제 전 매장·순서 그대로 돌아온다.
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  // 관리자만 코스 삭제 가능
  const authResult = await requireAdmin()
  if (isErrorResponse(authResult)) return authResult

  const { user } = authResult
  const { id } = await params

  try {
    // 삭제되지 않은 코스만 조건부 갱신 (동시에 두 번 눌러도 한 번만 처리, 이미 삭제된 코스는 404)
    const result = await prisma.storeTemplate.updateMany({
      where: { id, isDeleted: false },
      data: { isDeleted: true, deletedAt: new Date(), deletedById: user.id },
    })

    if (result.count === 0) {
      return ApiErrors.notFound("코스을 찾을 수 없습니다")
    }

    return apiSuccess({ deleted: true })
  } catch (error) {
    console.error("코스 삭제 오류:", error)
    return ApiErrors.internalError("코스 삭제 중 오류가 발생했습니다")
  }
}
