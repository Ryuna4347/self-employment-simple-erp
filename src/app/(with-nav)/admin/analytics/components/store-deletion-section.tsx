"use client"

import { useEffect, useState, type CSSProperties } from "react"
import dynamic from "next/dynamic"
import { ChevronRight, Loader2 } from "lucide-react"
import { MountOnFirstOpen } from "@/components/common/mount-on-first-open"
import { cn } from "@/lib/utils"
import { preloadOnIdle } from "@/lib/preload-on-idle"
import { STORE_DELETION_REASON_LABELS } from "@/lib/store-deletion"
import type { AnalyticsPeriod, StoreDeletionTrendBucket } from "@/types/analytics"
import { useStoreDeletions } from "../hooks/use-store-deletions"
import { SegmentedControl } from "./segmented-control"
import {
  REASON_COLORS,
  STORE_DELETION_MODES,
  countsFor,
  deltaArrow,
  formatDelta,
  sumCounts,
  visibleReasonKeys,
  type StoreDeletionMode,
} from "./store-deletion-shared"

// 상세 모달은 "자세히 보기"를 누를 때만 필요하므로 분리 (로더는 미리 받기와 공유)
const loadDetailModal = () => import("./store-deletion-detail-modal")
const StoreDeletionDetailModal = dynamic(
  () => loadDetailModal().then((m) => m.StoreDeletionDetailModal),
  { ssr: false },
)

/** 차트 영역 높이(px) */
const PLOT_HEIGHT = 140

/** 막대 아래 월 라벨: 좁은 화면에서도 잘리지 않게 숫자만, 첫 칸·1월은 연도 포함 ("25.12", "1", "2" …) */
function monthLabel(bucket: StoreDeletionTrendBucket, index: number): string {
  return index === 0 || bucket.month === 1 ? `${String(bucket.year).slice(2)}.${bucket.month}` : String(bucket.month)
}

/** 툴팁 가로 위치: 양 끝 칸은 화면 밖으로 나가지 않게 막대 쪽 가장자리에 맞춘다 */
function tooltipPosition(index: number, count: number): CSSProperties {
  const slot = 100 / count
  if (index < 3) return { left: `${index * slot}%` }
  if (index > count - 4) return { right: `${(count - 1 - index) * slot}%` }
  return { left: `${(index + 0.5) * slot}%`, transform: "translateX(-50%)" }
}

interface StoreDeletionSectionProps {
  period: AnalyticsPeriod
  year: number
  month: number
  /** 상단 직원 필터 사용 중 (이 섹션은 적용하지 않음을 안내) */
  isStaffFiltered?: boolean
}

/**
 * 매장 삭제 추이 (사유별 월별 누적 막대)
 *
 * 분석 화면에는 차트만 두고, 요약·사유별 증감·삭제 매장 목록은 "자세히 보기" 모달에서 보여준다.
 * 기준은 삭제 이력(StoreDeletionLog). 삭제 → 복구 → 재삭제는 삭제 2건으로 남고,
 * "복구 제외"는 나중에 복구된 삭제를 빼고 센다. 직원 필터는 적용하지 않는다 (매장 단위 지표).
 */
export function StoreDeletionSection({ period, year, month, isStaffFiltered = false }: StoreDeletionSectionProps) {
  const [mode, setMode] = useState<StoreDeletionMode>("include")
  // 툴팁을 띄운 달 (마우스 올림·탭·포커스). null이면 툴팁 없음
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)

  const { data, isLoading, isError, isFetching } = useStoreDeletions({ period, year, month })

  // 차트를 그린 뒤 유휴 시간에 상세 모달 청크를 미리 받아 첫 오픈 지연을 없앤다
  const hasData = !!data
  useEffect(() => {
    if (!hasData) return
    return preloadOnIdle([loadDetailModal])
  }, [hasData])

  const header = (
    <div className="mb-1 flex flex-wrap items-center gap-2">
      <h2 id="store-deletion-title" className="mr-auto text-sm font-semibold text-gray-900">
        매장 삭제 추이
      </h2>
      {isFetching && !isLoading && (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="갱신 중" />
      )}
      <SegmentedControl options={STORE_DELETION_MODES} value={mode} onChange={setMode} ariaLabel="복구된 삭제 포함 여부" />
    </div>
  )

  if (!data) {
    return (
      <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="store-deletion-title">
        {header}
        <div className="flex items-center justify-center py-10">
          {isError ? (
            <p className="text-sm text-destructive">매장 삭제 추이를 불러오지 못했습니다.</p>
          ) : (
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          )}
        </div>
      </section>
    )
  }

  const bars = data.trend.map((bucket) => {
    const counts = countsFor(bucket.deleted, bucket.restored, mode)
    return { bucket, counts, total: sumCounts(counts) }
  })
  // 세로축 최댓값은 짝수로 올림 → 중간 눈금도 정수 (건수에 소수 눈금이 생기지 않게)
  const max = Math.max(2, Math.ceil(Math.max(...bars.map((bar) => bar.total)) / 2) * 2)
  const reasonKeys = visibleReasonKeys(...bars.map((bar) => bar.counts))
  const activeIndex = bars.findIndex((bar) => bar.bucket.key === activeKey)
  const active = activeIndex >= 0 ? bars[activeIndex] : null

  // 한 줄 요약: 선택 기간 삭제 건수와 이전 기간 대비
  const currentTotal = sumCounts(countsFor(data.current.deleted, data.current.restoredOfDeleted, mode))
  const previousTotal = sumCounts(countsFor(data.previous.deleted, data.previous.restoredOfDeleted, mode))

  return (
    <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="store-deletion-title">
      {header}
      <p className="mb-3 text-[0.6875rem] text-gray-400">
        {period === "month" ? "선택한 달까지 최근 12개월" : `${year}년 1~12월`} · 삭제 시각(KST) 기준.
        {mode === "include" ? " 나중에 복구된 삭제도 셉니다." : " 나중에 복구된 삭제는 뺍니다."}
        {isStaffFiltered && " 직원 필터는 적용되지 않고 전체 매장 기준입니다."}
      </p>

      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm text-gray-700">
          <span className="text-gray-500">{data.current.shortLabel} 삭제</span>{" "}
          <span className="font-semibold text-gray-900">{currentTotal}건</span>
          <span className="ml-1.5 text-xs text-gray-500">
            {data.previous.shortLabel} 대비 {deltaArrow(currentTotal - previousTotal)}
            {formatDelta(currentTotal, previousTotal, false)}
          </span>
        </p>
        {/* 범례 */}
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600" aria-label="범례">
          {reasonKeys.map((key) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
              {STORE_DELETION_REASON_LABELS[key]}
            </li>
          ))}
        </ul>
      </div>

      {/* 사유별 누적 막대 (월) */}
      <div className="flex gap-2">
        {/* 세로축: 최댓값·중간값·0 */}
        <div className="relative w-5 shrink-0 text-right text-[0.625rem] text-gray-400" style={{ height: PLOT_HEIGHT }} aria-hidden>
          <span className="absolute right-0 top-0 -translate-y-1/2">{max}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT / 2 }}>
            {max / 2}
          </span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_HEIGHT }} onMouseLeave={() => setActiveKey(null)}>
            {/* 격자 */}
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-gray-200" />
            <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-gray-100" style={{ top: PLOT_HEIGHT / 2 }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-gray-300" />

            <div className="absolute inset-0 flex items-end gap-1">
              {bars.map(({ bucket, counts, total }) => {
                const isActive = bucket.key === activeKey
                const segments = reasonKeys.filter((key) => counts[key] > 0)
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    // 마우스: 올리면 표시·영역을 벗어나면 닫기 / 터치: 탭하면 표시, 다른 곳을 누르면(blur) 닫기
                    onClick={() => setActiveKey(bucket.key)}
                    onMouseEnter={() => setActiveKey(bucket.key)}
                    onFocus={() => setActiveKey(bucket.key)}
                    onBlur={() => setActiveKey(null)}
                    aria-label={`${bucket.year}년 ${bucket.month}월 삭제 ${total}건`}
                    className={cn(
                      "flex h-full min-w-0 flex-1 items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                      isActive && "bg-gray-100",
                    )}
                  >
                    {/* 막대 폭은 칸의 60% (최대 24px), 사유 사이 2px 간격, 맨 위 조각만 둥글게 */}
                    <span className="flex w-3/5 max-w-6 flex-col-reverse gap-[2px]">
                      {segments.map((key, i) => (
                        <span
                          key={key}
                          className={cn("block shrink-0", i === segments.length - 1 && "rounded-t-[4px]")}
                          style={{
                            height: Math.max(2, (counts[key] / max) * PLOT_HEIGHT - 2),
                            backgroundColor: REASON_COLORS[key],
                          }}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* 툴팁 (그 달 사유별 건수) */}
            {active && (
              <div
                role="status"
                className="pointer-events-none absolute top-0 z-10 w-44 whitespace-nowrap rounded-md border border-gray-200 bg-white px-2.5 py-2 text-xs shadow-md"
                style={tooltipPosition(activeIndex, bars.length)}
              >
                <p className="mb-1 font-medium text-gray-900">
                  {active.bucket.year}년 {active.bucket.month}월 · {active.total}건
                </p>
                {active.bucket.isFuture ? (
                  <p className="text-gray-400">아직 오지 않은 달</p>
                ) : (
                  <ul className="space-y-0.5 text-gray-600">
                    {reasonKeys.map((key) => (
                      <li key={key} className="flex items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
                        <span className="mr-auto">{STORE_DELETION_REASON_LABELS[key]}</span>
                        <span className="tabular-nums text-gray-900">{active.counts[key]}</span>
                        {mode === "include" && active.bucket.restored[key] > 0 && (
                          <span className="text-gray-400">(복구 {active.bucket.restored[key]})</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* 가로축 */}
          <div className="mt-1 flex gap-1" aria-hidden>
            {bars.map(({ bucket }, index) => (
              <span
                key={bucket.key}
                className={cn(
                  "min-w-0 flex-1 whitespace-nowrap text-center text-[0.625rem] tracking-tight",
                  bucket.key === activeKey ? "font-semibold text-gray-900" : "text-gray-400",
                )}
              >
                {monthLabel(bucket, index)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsDetailOpen(true)}
        className="mt-3 flex w-full items-center justify-center gap-0.5 rounded-md border border-gray-200 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        자세히 보기 (사유별 증감 · 삭제 매장 목록)
        <ChevronRight className="size-3.5" />
      </button>

      {/* 상세 모달 (처음 열 때 마운트) */}
      <MountOnFirstOpen open={isDetailOpen}>
        <StoreDeletionDetailModal
          open={isDetailOpen}
          onOpenChange={setIsDetailOpen}
          data={data}
          mode={mode}
          onModeChange={setMode}
        />
      </MountOnFirstOpen>
    </section>
  )
}
