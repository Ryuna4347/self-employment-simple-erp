import { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"

/**
 * POST /api/admin/deleted-stores/[id]/restore
 * 삭제된 매장 복구 (ADMIN 전용)
 *
 * 매장 삭제는 `isDeleted`/`deletedAt`만 바꾸는 soft delete이고, 품목(StoreItem)·근무기록·
 * 코스 멤버(StoreTemplateMember)는 그대로 보존된다. 그래서 플래그만 되돌리면
 * `isDeleted` 필터로 가려지던 화면(매장 목록, 코스, 근무기록 매장 선택)에 다시 나타나고
 * 대시보드 "제거된 매장"(`isDeleted: true`)에서는 빠진다.
 *
 * 삭제 이력(`StoreDeletionLog`)은 지우지 않고 아직 복구되지 않은 줄에 복구 시각·복구자만 채운다.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdmin()
  if (isErrorResponse(authResult)) return authResult

  try {
    const { id } = await params

    const restored = await prisma.$transaction(async (tx) => {
      // 삭제 상태인 매장만 복구 (동시에 두 번 눌러도 한 번만 처리되도록 조건부 갱신)
      const result = await tx.store.updateMany({
        where: { id, isDeleted: true },
        data: { isDeleted: false, deletedAt: null },
      })
      if (result.count === 0) return false

      await tx.storeDeletionLog.updateMany({
        where: { storeId: id, restoredAt: null },
        data: { restoredAt: new Date(), restoredByUserId: authResult.user.id },
      })
      return true
    })

    if (!restored) {
      return ApiErrors.notFound("삭제된 매장을 찾을 수 없습니다")
    }

    const store = await prisma.store.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        // 삭제된 코스의 멤버는 복구해도 보이지 않으므로 제외
        _count: { select: { templateMembers: { where: { template: { isDeleted: false } } } } },
      },
    })

    return apiSuccess(
      {
        id,
        name: store?.name ?? "",
        // 다시 표시되는 코스 수
        restoredTemplateCount: store?._count.templateMembers ?? 0,
      },
      200,
      "매장이 복구되었습니다",
    )
  } catch (error) {
    console.error("[/api/admin/deleted-stores/[id]/restore] POST error:", error)
    return ApiErrors.internalError("매장 복구 중 오류가 발생했습니다")
  }
}
