import { prisma } from "@/lib/prisma"
import { requireAdmin, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { CollectionConflictError, consolidateAndCollect } from "@/lib/collection-utils"

interface RouteContext {
  params: Promise<{ id: string }>
}

// 수금 확인 요청 승인
export async function POST(request: Request, context: RouteContext) {
  const authResult = await requireAdmin()
  if (isErrorResponse(authResult)) return authResult

  const { user } = authResult
  const { id } = await context.params

  const collectionRequest = await prisma.collectionRequest.findUnique({
    where: { id },
    select: {
      requesterId: true,
      createdAt: true,
      items: { select: { workRecordId: true } },
    },
  })

  if (!collectionRequest) {
    return ApiErrors.notFound("수금 확인 요청을 찾을 수 없습니다")
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. PENDING일 때만 승인으로 바꿔 요청을 선점
      // (동시에 여러 번 승인해도 한 번만 통과. 수금 처리에 실패하면 함께 롤백된다)
      const claimed = await tx.collectionRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewerId: user.id,
          reviewedAt: new Date(),
        },
      })
      if (claimed.count === 0) {
        throw new CollectionConflictError("이미 처리된 요청입니다")
      }

      // 2. 이월 수금 통합 처리 (UNCOLLECTED 기록만 처리됨)
      const collectResult = await consolidateAndCollect(
        tx,
        collectionRequest.items.map((item) => item.workRecordId),
        collectionRequest.requesterId, // 요청자
        collectionRequest.createdAt, // 요청 시점
      )
      if (collectResult.updatedCount === 0) {
        throw new CollectionConflictError("요청에 포함된 기록이 이미 모두 처리되어 승인할 수 없습니다")
      }

      return collectResult
    })

    return apiSuccess(result)
  } catch (error) {
    if (error instanceof CollectionConflictError) {
      return ApiErrors.validationError(error.message)
    }
    console.error("수금 확인 요청 승인 오류:", error)
    return ApiErrors.internalError("승인 처리 중 오류가 발생했습니다")
  }
}
