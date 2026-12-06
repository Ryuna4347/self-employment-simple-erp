import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import type { AnalyticsData, AnalyticsPeriod } from "@/types/analytics"

interface AnalyticsResponse {
  data: AnalyticsData
}

interface UseAnalyticsParams {
  period: AnalyticsPeriod
  year: number
  /** period가 month일 때만 사용 */
  month: number
  /** 방문 직원 필터. "all"이면 전체 */
  userId: string
}

const ANALYTICS_KEY = ["admin", "analytics"] as const

/**
 * 관리자 지역·직원·요일 분석 조회 훅 (GET /api/admin/analytics)
 *
 * 필터를 바꾸는 동안 이전 결과를 유지해(placeholderData) 지도·표가 깜빡이지 않게 한다.
 */
export function useAnalytics({ period, year, month, userId }: UseAnalyticsParams) {
  const monthParam = period === "month" ? month : undefined
  const userParam = userId === "all" ? undefined : userId

  return useQuery({
    queryKey: [...ANALYTICS_KEY, { period, year, month: monthParam, userId: userParam }],
    queryFn: async () => {
      const params = new URLSearchParams({ period, year: String(year) })
      if (monthParam !== undefined) params.set("month", String(monthParam))
      if (userParam) params.set("userId", userParam)
      const response = await apiClient<AnalyticsResponse>(`/api/admin/analytics?${params.toString()}`)
      return response.data
    },
    placeholderData: keepPreviousData,
  })
}
