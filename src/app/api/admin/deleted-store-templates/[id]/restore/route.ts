import { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"

/**
 * POST /api/admin/deleted-store-templates/[id]/restore
 * 삭제된 코스 복구 (ADMIN 전용)
 *
 * 코스 삭제는 `isDeleted`/`deletedAt`/`deletedById`만 기록하는 soft delete이고 멤버는 보존된다.
 * 그래서 플래그만 되돌리면 삭제 전 매장·순서 그대로 코스 목록과 적용 모달에 다시 나타난다.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdmin()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { id } = await params

    // 삭제 상태인 코스만 복구 (동시에 두 번 눌러도 한 번만 처리되도록 조건부 갱신)
    const result = await prisma.storeTemplate.updateMany({
      where: { id, isDeleted: true },
      data: { isDeleted: false, deletedAt: null, deletedById: null },
    })

    if (result.count === 0) {
      return ApiErrors.notFound("삭제된 코스를 찾을 수 없습니다")
    }

    const template = await prisma.storeTemplate.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        creator: { select: { isDeleted: true } },
        _count: { select: { members: { where: { store: { isDeleted: false } } } } },
      },
    })

    return apiSuccess(
      {
        id,
        name: template?.name ?? "",
        memberCount: template?._count.members ?? 0,
        // 담당자가 삭제된 직원이면 코스 수정에서 다른 직원에게 이전해야 함
        ownerDeleted: template?.creator.isDeleted ?? false,
      },
      200,
      "코스가 복구되었습니다",
    )
  } catch (error) {
    console.error("[/api/admin/deleted-store-templates/[id]/restore] POST error:", error)
    return ApiErrors.internalError("코스 복구 중 오류가 발생했습니다")
  }
}
