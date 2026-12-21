import { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"

interface RouteParams {
  params: Promise<{ id: string }>
}

/**
 * GET /api/store-templates/[id]/items
 * 코스 챙길 물품 조회 (코스 매장 방문 순서대로 매장별 기본 품목)
 *
 * - 코스 조회와 같이 모든 역할 조회 가능 (VIEWER 포함)
 * - 삭제된 코스는 404, 삭제된 매장은 제외 (코스 조회와 동일)
 * - 품목 없는 매장도 순서 유지를 위해 빈 배열로 포함
 * - 금액(amount)은 물품 챙기기와 무관해 내려주지 않음
 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const authResult = await requireAuth()
  if (isErrorResponse(authResult)) return authResult

  const { id } = await params

  try {
    // 소프트 삭제된 코스는 없는 코스로 취급 (코스 상세 조회와 동일)
    const template = await prisma.storeTemplate.findUnique({
      where: { id, isDeleted: false },
      select: {
        id: true,
        name: true,
        members: {
          where: { store: { isDeleted: false } },
          orderBy: { order: "asc" },
          select: {
            store: {
              select: {
                id: true,
                name: true,
                address: true,
                // 품목 등록 순서 (cuid는 생성 순으로 증가)
                storeItems: {
                  orderBy: { id: "asc" },
                  select: { id: true, name: true, quantity: true },
                },
              },
            },
          },
        },
      },
    })

    if (!template) {
      return ApiErrors.notFound("코스를 찾을 수 없습니다")
    }

    return apiSuccess({
      templateId: template.id,
      templateName: template.name,
      stores: template.members.map(({ store }) => ({
        storeId: store.id,
        name: store.name,
        address: store.address,
        items: store.storeItems,
      })),
    })
  } catch (error) {
    console.error("코스 챙길 물품 조회 오류:", error)
    return ApiErrors.internalError("챙길 물품 조회 중 오류가 발생했습니다")
  }
}
