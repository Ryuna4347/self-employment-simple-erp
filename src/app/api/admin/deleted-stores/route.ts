import { format } from "date-fns"
import { prisma } from "@/lib/prisma"
import { requireAdminRead, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { toKSTLocal } from "@/lib/date-utils"

/** 이름·주소가 같은 매장인지 비교하기 위한 키 (앞뒤 공백 무시) */
function duplicateKey(name: string, address: string): string {
  return `${name.trim()}\n${address.trim()}`
}

/**
 * GET /api/admin/deleted-stores
 * 삭제된 매장 목록 (ADMIN + VIEWER 조회)
 *
 * 의도된 soft delete 필터 예외: 복구 화면이므로 `isDeleted: true` 매장만 조회한다.
 * 대시보드 "제거된 매장"과 달리 근무기록이 없는 매장도 모두 포함한다.
 */
export async function GET() {
  const authResult = await requireAdminRead()
  if (isErrorResponse(authResult)) return authResult

  try {
    const stores = await prisma.store.findMany({
      where: { isDeleted: true },
      select: {
        id: true,
        name: true,
        address: true,
        managerName: true,
        PaymentType: true,
        deletedAt: true,
        assignedUser: { select: { id: true, name: true } },
        _count: {
          select: {
            workRecords: true,
            // 삭제된 코스의 멤버는 복구해도 보이지 않으므로 제외
            templateMembers: { where: { template: { isDeleted: false } } },
          },
        },
        // 삭제 이력 (최신순). 첫 줄이 현재 삭제분(restoredAt null)
        deletionLogs: {
          select: {
            id: true,
            reason: true,
            reasonDetail: true,
            deletedAt: true,
            restoredAt: true,
            deletedBy: { select: { name: true } },
          },
          orderBy: [{ deletedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        },
      },
      // deletedAt 도입 전에 삭제된 매장(null)은 맨 뒤로
      orderBy: [{ deletedAt: { sort: "desc", nulls: "last" } }, { name: "asc" }],
    })

    // 삭제 후 같은 이름·주소로 다시 등록한 활성 매장이 있으면 복구 시 중복되므로 표시해 준다
    const activeSameName =
      stores.length > 0
        ? await prisma.store.findMany({
            where: {
              isDeleted: false,
              name: { in: [...new Set(stores.map((store) => store.name))] },
            },
            select: { name: true, address: true },
          })
        : []
    const activeKeys = new Set(
      activeSameName.map((store) => duplicateKey(store.name, store.address)),
    )

    const toKSTDate = (date: Date | null) => (date ? format(toKSTLocal(date), "yyyy-MM-dd") : null)

    return apiSuccess(
      stores.map((store) => {
        // 현재 삭제분 사유 (이력이 없는 경우는 백필 누락뿐이라 null로 둔다)
        const current = store.deletionLogs.find((log) => log.restoredAt === null) ?? null
        return {
          id: store.id,
          name: store.name,
          address: store.address,
          managerName: store.managerName,
          PaymentType: store.PaymentType,
          // KST 날짜 (deletedAt 도입 전 삭제 매장은 null)
          deletedAt: toKSTDate(store.deletedAt),
          assignedUser: store.assignedUser,
          workRecordCount: store._count.workRecords,
          // 복구 시 다시 표시될 코스 수 (코스 멤버는 삭제 시에도 보존됨)
          templateCount: store._count.templateMembers,
          hasActiveDuplicate: activeKeys.has(duplicateKey(store.name, store.address)),
          reason: current?.reason ?? null,
          reasonDetail: current?.reasonDetail ?? null,
          deletedByName: current?.deletedBy?.name ?? null,
          // 삭제된 횟수 (삭제 → 복구 → 재삭제면 2)
          deletionCount: store.deletionLogs.length,
          // 지난 삭제·복구 이력 (현재 삭제분 제외, 최신순)
          pastDeletions: store.deletionLogs
            .filter((log) => log !== current)
            .map((log) => ({
              id: log.id,
              reason: log.reason,
              reasonDetail: log.reasonDetail,
              deletedAt: toKSTDate(log.deletedAt),
              restoredAt: toKSTDate(log.restoredAt),
            })),
        }
      }),
    )
  } catch (error) {
    console.error("[/api/admin/deleted-stores] GET error:", error)
    return ApiErrors.internalError("삭제된 매장 목록을 불러오지 못했습니다")
  }
}
