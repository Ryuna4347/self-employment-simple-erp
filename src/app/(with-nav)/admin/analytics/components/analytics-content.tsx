"use client"

import { useState } from "react"
import { CalendarDays, DollarSign, Loader2, MapPin, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RefreshFab } from "@/components/common/refresh-fab"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useUsers } from "@/hooks/use-users"
import { toKSTDateString } from "@/lib/date-utils"
import type { AnalyticsPeriod } from "@/types/analytics"
import { useAnalytics } from "../hooks/use-analytics"
import { RegionSection } from "./region-section"
import { StaffRegionSection } from "./staff-region-section"
import { WeekdayHeatmap } from "./weekday-heatmap"
import { StoreDeletionSection } from "./store-deletion-section"
import { SegmentedControl } from "./segmented-control"
import { formatWon, formatWonShort } from "./scale"

const PERIODS: { value: AnalyticsPeriod; label: string }[] = [
  { value: "month", label: "월별" },
  { value: "year", label: "연간" },
]

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1)

/** 연도 옵션 (2024 ~ 현재 연도, 대시보드와 동일) */
function getYearOptions(currentYear: number): number[] {
  const years: number[] = []
  for (let y = 2024; y <= currentYear; y++) years.push(y)
  return years
}

/**
 * 관리자 지역·직원 분석 메인
 *
 * 기간(월별/연간)·직원 필터 → 요약 카드, 지역 지도, 직원별 근무 지역, 요일별 근무.
 * 읽기 전용 화면이라 VIEWER도 같은 화면을 본다 (쓰기 액션 없음).
 */
export function AnalyticsContent() {
  const [todayYear, todayMonth] = toKSTDateString().split("-").map(Number)
  const [period, setPeriod] = useState<AnalyticsPeriod>("month")
  const [year, setYear] = useState(todayYear)
  const [month, setMonth] = useState(todayMonth)
  const [userId, setUserId] = useState("all")

  const { data: users } = useUsers()
  const staffOptions = (users ?? []).filter((u) => u.role !== "VIEWER")

  const { data, isLoading, isError, isFetching, refetch } = useAnalytics({ period, year, month, userId })

  const isCurrentPeriod = year === todayYear && (period === "year" || month === todayMonth)

  return (
    <div className="mx-auto max-w-7xl px-4 py-4">
      {/* 필터 */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-[100px]" size="sm" aria-label="연도">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {getYearOptions(todayYear).map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}년
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {period === "month" && (
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-[90px]" size="sm" aria-label="월">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTH_OPTIONS.map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {m}월
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Button
          variant="outline"
          size="sm"
          disabled={isCurrentPeriod}
          onClick={() => {
            setYear(todayYear)
            setMonth(todayMonth)
          }}
        >
          {period === "month" ? "이번 달" : "올해"}
        </Button>

        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger className="w-[130px]" size="sm" aria-label="직원">
            <SelectValue placeholder="직원" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 직원</SelectItem>
            {staffOptions.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="ml-auto flex items-center gap-2">
          {isFetching && !isLoading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="갱신 중" />}
          <SegmentedControl options={PERIODS} value={period} onChange={setPeriod} ariaLabel="조회 기간" />
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {isError && !data && (
        <div className="flex items-center justify-center py-20">
          <p className="text-sm text-destructive">데이터를 불러오는 중 오류가 발생했습니다.</p>
        </div>
      )}

      {data && (
        <>
          {/* 요약 */}
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <SummaryCard
              label="매출"
              value={formatWonShort(data.summary.revenue)}
              title={formatWon(data.summary.revenue)}
              icon={<DollarSign className="size-4 text-blue-500" />}
              iconBg="bg-blue-100"
              valueClass="text-blue-600"
            />
            <SummaryCard
              label="방문"
              value={`${data.summary.visits.toLocaleString()}건`}
              icon={<TrendingUp className="size-4 text-green-500" />}
              iconBg="bg-green-100"
              valueClass="text-green-600"
            />
            <SummaryCard
              label={userId === "all" ? "방문 매장 / 활성 매장" : "방문 매장 / 담당 매장"}
              value={`${data.summary.visitedStores} / ${data.summary.activeStores}곳`}
              icon={<MapPin className="size-4 text-purple-500" />}
              iconBg="bg-purple-100"
              valueClass="text-purple-600"
            />
            <SummaryCard
              label="근무일 (연인원)"
              value={`${data.summary.workDays.toLocaleString()}일`}
              icon={<CalendarDays className="size-4 text-orange-500" />}
              iconBg="bg-orange-100"
              valueClass="text-orange-600"
            />
          </div>

          <RegionSection regions={data.regions} metroTotals={data.metroTotals} isStaffFiltered={userId !== "all"} />
          <StaffRegionSection staff={data.staff} />
          <WeekdayHeatmap weekdays={data.weekdays} />
        </>
      )}

      {/* 매장 삭제 추이: 자체 조회(직원 필터 미적용)라 위 데이터와 별개로 표시 */}
      <StoreDeletionSection period={period} year={year} month={month} isStaffFiltered={userId !== "all"} />

      <RefreshFab onRefresh={() => refetch()} isFetching={isFetching} />
    </div>
  )
}

function SummaryCard({
  label,
  value,
  title,
  icon,
  iconBg,
  valueClass,
}: {
  label: string
  value: string
  title?: string
  icon: React.ReactNode
  iconBg: string
  valueClass: string
}) {
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm text-gray-600">{label}</p>
        <div className={`flex size-8 shrink-0 items-center justify-center rounded-full ${iconBg}`}>{icon}</div>
      </div>
      <p className={`text-lg font-semibold ${valueClass}`} title={title}>
        {value}
      </p>
    </div>
  )
}
