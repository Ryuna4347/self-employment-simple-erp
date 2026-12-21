import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import type { AnalyticsPeriod, StoreDeletionAnalytics } from "@/types/analytics"

interface StoreDeletionsResponse {
  data: StoreDeletionAnalytics
}

interface UseStoreDeletionsParams {
  period: AnalyticsPeriod
  year: number
  /** period가 month일 때만 사용 */
  month: number
}

/**
 * 매장 삭제 추이·사유별 증감 조회 훅 (GET /api/admin/analytics/store-deletions)
 *
 * ["admin"] 하위 키라 매장 삭제·복구 시 함께 무효화된다. 직원 필터는 받지 않는다 (매장 단위 지표).
 */
export function useStoreDeletions({ period, year, month }: UseStoreDeletionsParams) {
  const monthParam = period === "month" ? month : undefined

  return useQuery({
    queryKey: ["admin", "analytics", "store-deletions", { period, year, month: monthParam }],
    queryFn: async () => {
      const params = new URLSearchParams({ period, year: String(year) })
      if (monthParam !== undefined) params.set("month", String(monthParam))
      const response = await apiClient<StoreDeletionsResponse>(
        `/api/admin/analytics/store-deletions?${params.toString()}`,
      )
      return response.data
    },
    placeholderData: keepPreviousData,
  })
}
