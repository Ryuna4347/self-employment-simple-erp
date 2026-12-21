import { format } from "date-fns"
import { prisma } from "@/lib/prisma"
import { requireAdminRead, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { toKSTLocal } from "@/lib/date-utils"

/**
 * GET /api/admin/deleted-store-templates
 * 삭제된 코스 목록 (ADMIN + VIEWER 조회)
 *
 * 의도된 soft delete 필터 예외: 복구용이므로 `isDeleted: true` 코스만 조회한다.
 * 최근 삭제 순(소프트 삭제 도입 전 하드 삭제된 코스는 남아 있지 않음).
 */
export async function GET() {
  const authResult = await requireAdminRead()
  if (isErrorResponse(authResult)) return authResult

  try {
    const templates = await prisma.storeTemplate.findMany({
      where: { isDeleted: true },
      select: {
        id: true,
        name: true,
        description: true,
        deletedAt: true,
        creator: { select: { id: true, name: true, isDeleted: true } },
        deletedBy: { select: { id: true, name: true } },
        // 복구 시 보이는 멤버 수 (삭제된 매장의 멤버는 코스 조회에서 제외되므로 함께 제외)
        _count: { select: { members: { where: { store: { isDeleted: false } } } } },
      },
      orderBy: [{ deletedAt: { sort: "desc", nulls: "last" } }, { name: "asc" }],
    })

    return apiSuccess(
      templates.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        // 코스 담당자. 삭제된 직원이면 복구 후 담당자 이전 필요
        owner: template.creator,
        deletedBy: template.deletedBy,
        // KST 일시 (yyyy-MM-dd HH:mm)
        deletedAt: template.deletedAt
          ? format(toKSTLocal(template.deletedAt), "yyyy-MM-dd HH:mm")
          : null,
        memberCount: template._count.members,
      })),
    )
  } catch (error) {
    console.error("[/api/admin/deleted-store-templates] GET error:", error)
    return ApiErrors.internalError("삭제된 코스 목록을 불러오지 못했습니다")
  }
}
