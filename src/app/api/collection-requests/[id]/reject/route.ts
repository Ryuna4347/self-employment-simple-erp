import { prisma } from "@/lib/prisma"
import { requireAdmin, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"

interface RouteContext {
  params: Promise<{ id: string }>
}

// 수금 확인 요청 거부
export async function POST(request: Request, context: RouteContext) {
  const authResult = await requireAdmin()
  if (isErrorResponse(authResult)) return authResult

  const { user } = authResult
  const { id } = await context.params

  const collectionRequest = await prisma.collectionRequest.findUnique({
    where: { id },
    select: { id: true },
  })

  if (!collectionRequest) {
    return ApiErrors.notFound("수금 확인 요청을 찾을 수 없습니다")
  }

  // PENDING일 때만 거부 (동시에 승인된 요청을 거부로 덮어쓰지 않도록 조건부 갱신)
  const result = await prisma.collectionRequest.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: "REJECTED",
      reviewerId: user.id,
      reviewedAt: new Date(),
    },
  })

  if (result.count === 0) {
    return ApiErrors.validationError("이미 처리된 요청입니다")
  }

  return apiSuccess({ rejected: true })
}
