"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  STORE_DELETION_REASON_KEYS,
  STORE_DELETION_REASON_LABELS,
  formatStoreDeletionReason,
  type StoreDeletionReasonKey,
} from "@/lib/store-deletion"
import type { AnalyticsPeriod, StoreDeletionCounts, StoreDeletionTrendBucket } from "@/types/analytics"
import { useStoreDeletions } from "../hooks/use-store-deletions"
import { SegmentedControl } from "./segmented-control"

type Mode = "include" | "exclude"

const MODES: { value: Mode; label: string }[] = [
  { value: "include", label: "복구 포함" },
  { value: "exclude", label: "복구 제외" },
]

/**
 * 사유 색 (분류 = 범주형, 고정 순서). 기록 없음은 범주가 아니라 중립 회색.
 * 4색은 인접 쌍 색각 이상 구분(ΔE ≥ 8)을 검증한 팔레트. 흰 배경 대비가 3:1 미만인 색이 있어
 * 막대 아래 월별 상세와 사유별 표로 숫자를 함께 보여준다.
 */
const REASON_COLORS: Record<StoreDeletionReasonKey, string> = {
  CLOSED: "#257de0",
  STORE_REASON: "#f47230",
  TRANSFERRED: "#00b894",
  OTHER: "#f2a600",
  UNSPECIFIED: "#a1a1aa",
}

/** 차트 영역 높이(px) */
const PLOT_HEIGHT = 140
/** 삭제 목록 처음 표시 건수 */
const ENTRIES_PREVIEW = 5

/** 모드에 따른 사유별 건수 (복구 제외 = 삭제 - 그 중 복구된 건) */
function countsFor(deleted: StoreDeletionCounts, restored: StoreDeletionCounts, mode: Mode): StoreDeletionCounts {
  if (mode === "include") return deleted
  return Object.fromEntries(
    STORE_DELETION_REASON_KEYS.map((key) => [key, deleted[key] - restored[key]]),
  ) as StoreDeletionCounts
}

const sumCounts = (counts: StoreDeletionCounts) =>
  STORE_DELETION_REASON_KEYS.reduce((sum, key) => sum + counts[key], 0)

/** 증감 표기 ("+2 (50%)", "−1", "0"). withRate=false면 비율 생략 (좁은 요약 카드용) */
function formatDelta(current: number, previous: number, withRate = true): string {
  const diff = current - previous
  if (diff === 0) return "0"
  const sign = diff > 0 ? "+" : "−"
  const rate = withRate && previous > 0 ? ` (${Math.round((Math.abs(diff) / previous) * 100)}%)` : ""
  return `${sign}${Math.abs(diff)}${rate}`
}

const deltaArrow = (diff: number) => (diff > 0 ? "▲" : diff < 0 ? "▼" : "")

/** 막대 아래 월 라벨: 좁은 화면에서도 잘리지 않게 숫자만, 첫 칸·1월은 연도 포함 ("25.12", "1", "2" …) */
function monthLabel(bucket: StoreDeletionTrendBucket, index: number): string {
  return index === 0 || bucket.month === 1 ? `${String(bucket.year).slice(2)}.${bucket.month}` : String(bucket.month)
}

interface StoreDeletionSectionProps {
  period: AnalyticsPeriod
  year: number
  month: number
  /** 상단 직원 필터 사용 중 (이 섹션은 적용하지 않음을 안내) */
  isStaffFiltered?: boolean
}

/**
 * 매장 삭제 추이 (사유별 누적 막대 + 사유별 증감 표 + 이번 기간 삭제 목록)
 *
 * 기준은 삭제 이력(StoreDeletionLog). 삭제 → 복구 → 재삭제는 삭제 2건으로 남고,
 * "복구 제외"는 나중에 복구된 삭제를 빼고 센다. 직원 필터는 적용하지 않는다 (매장 단위 지표).
 */
export function StoreDeletionSection({ period, year, month, isStaffFiltered = false }: StoreDeletionSectionProps) {
  const [mode, setMode] = useState<Mode>("include")
  // 상세를 볼 달 (null이면 오늘까지 중 마지막 달)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [showAllEntries, setShowAllEntries] = useState(false)

  const { data, isLoading, isError, isFetching } = useStoreDeletions({ period, year, month })

  const header = (
    <div className="mb-1 flex flex-wrap items-center gap-2">
      <h2 id="store-deletion-title" className="mr-auto text-sm font-semibold text-gray-900">
        매장 삭제 추이
      </h2>
      {isFetching && !isLoading && (
        <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="갱신 중" />
      )}
      <SegmentedControl options={MODES} value={mode} onChange={setMode} ariaLabel="복구된 삭제 포함 여부" />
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
  const pastBars = bars.filter((bar) => !bar.bucket.isFuture)
  const selected =
    bars.find((bar) => bar.bucket.key === selectedKey) ?? pastBars[pastBars.length - 1] ?? bars[bars.length - 1]

  const currentCounts = countsFor(data.current.deleted, data.current.restoredOfDeleted, mode)
  const previousCounts = countsFor(data.previous.deleted, data.previous.restoredOfDeleted, mode)
  const currentTotal = sumCounts(currentCounts)
  const previousTotal = sumCounts(previousCounts)
  const currentDeletedAll = sumCounts(data.current.deleted)

  // 기록 없음은 값이 있을 때만 범례·표에 표시
  const hasUnspecified =
    bars.some((bar) => bar.counts.UNSPECIFIED > 0) || currentCounts.UNSPECIFIED > 0 || previousCounts.UNSPECIFIED > 0
  const reasonKeys = STORE_DELETION_REASON_KEYS.filter((key) => key !== "UNSPECIFIED" || hasUnspecified)

  const entries = mode === "include" ? data.entries : data.entries.filter((entry) => entry.restoredAt === null)
  const visibleEntries = showAllEntries ? entries : entries.slice(0, ENTRIES_PREVIEW)

  return (
    <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="store-deletion-title">
      {header}
      <p className="mb-3 text-[0.6875rem] text-gray-400">
        {period === "month" ? "선택한 달까지 최근 12개월" : `${year}년 1~12월`} · 삭제 시각(KST) 기준.
        {mode === "include"
          ? " 나중에 복구된 삭제도 셉니다 (삭제 → 복구 → 재삭제는 2건)."
          : " 나중에 복구된 삭제는 뺍니다."}
        {data.undatedCount > 0 && ` 삭제일 기록이 없는 ${data.undatedCount}건은 추이에서 빠집니다.`}
        {isStaffFiltered && " 직원 필터는 적용되지 않고 전체 매장 기준입니다."}
      </p>

      {/* 요약: 이번 기간 vs 이전 기간 */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <MiniStat
          label={`삭제 · ${data.current.shortLabel}`}
          value={`${currentTotal}건`}
          sub={`${data.previous.shortLabel} ${previousTotal}건 ${deltaArrow(currentTotal - previousTotal)}${formatDelta(currentTotal, previousTotal, false)}`}
        />
        <MiniStat
          label={`복구 · ${data.current.shortLabel}`}
          value={`${data.current.restorations}건`}
          sub={`${data.previous.shortLabel} ${data.previous.restorations}건`}
        />
        <MiniStat
          label="순감소"
          value={`${currentDeletedAll - data.current.restorations}곳`}
          sub="전체 삭제 − 복구"
        />
      </div>

      {/* 범례 */}
      <ul className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600" aria-label="범례">
        {reasonKeys.map((key) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
            {STORE_DELETION_REASON_LABELS[key]}
          </li>
        ))}
      </ul>

      {/* 사유별 누적 막대 (월) */}
      <div className="flex gap-2">
        {/* 세로축: 최댓값·중간값만 */}
        <div className="relative w-5 shrink-0 text-right text-[0.625rem] text-gray-400" style={{ height: PLOT_HEIGHT }} aria-hidden>
          <span className="absolute right-0 top-0 -translate-y-1/2">{max}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT / 2 }}>
            {max / 2}
          </span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_HEIGHT }}>
            {/* 격자 */}
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-gray-200" />
            <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-gray-100" style={{ top: PLOT_HEIGHT / 2 }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-gray-300" />

            <div className="absolute inset-0 flex items-end gap-1">
              {bars.map(({ bucket, counts, total }) => {
                const isSelected = bucket.key === selected.bucket.key
                const segments = reasonKeys.filter((key) => counts[key] > 0)
                return (
                  <button
                    key={bucket.key}
                    type="button"
                    onClick={() => setSelectedKey(bucket.key)}
                    onMouseEnter={() => setSelectedKey(bucket.key)}
                    aria-pressed={isSelected}
                    aria-label={`${bucket.year}년 ${bucket.month}월 삭제 ${total}건`}
                    className={cn(
                      "flex h-full min-w-0 flex-1 items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                      isSelected && "bg-gray-100",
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
          </div>

          {/* 가로축 */}
          <div className="mt-1 flex gap-1" aria-hidden>
            {bars.map(({ bucket }, index) => (
              <span
                key={bucket.key}
                className={cn(
                  "min-w-0 flex-1 whitespace-nowrap text-center text-[0.625rem] tracking-tight",
                  bucket.key === selected.bucket.key ? "font-semibold text-gray-900" : "text-gray-400",
                )}
              >
                {monthLabel(bucket, index)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 선택한 달 상세 */}
      <div className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-xs" aria-live="polite">
        <p className="mb-1 font-medium text-gray-900">
          {selected.bucket.year}년 {selected.bucket.month}월 · 삭제 {selected.total}건
          {selected.bucket.isFuture && <span className="ml-1 font-normal text-gray-400">(아직 오지 않은 달)</span>}
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-gray-600">
          {reasonKeys.map((key) => (
            <li key={key} className="flex items-center gap-1">
              <span className="size-2 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
              {STORE_DELETION_REASON_LABELS[key]} {selected.counts[key]}
              {mode === "include" && selected.bucket.restored[key] > 0 && (
                <span className="text-gray-400">(복구 {selected.bucket.restored[key]})</span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* 사유별 증감 */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-xs">
          <caption className="sr-only">사유별 삭제 건수 증감</caption>
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              <th scope="col" className="py-1.5 text-left font-medium">사유</th>
              <th scope="col" className="py-1.5 text-right font-medium" title={data.current.label}>
                {data.current.shortLabel}
              </th>
              <th scope="col" className="py-1.5 text-right font-medium" title={data.previous.label}>
                {data.previous.shortLabel}
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">증감</th>
            </tr>
          </thead>
          <tbody>
            {reasonKeys.map((key) => {
              const diff = currentCounts[key] - previousCounts[key]
              return (
                <tr key={key} className="border-b border-gray-100">
                  <th scope="row" className="py-1.5 text-left font-normal text-gray-700">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
                      {STORE_DELETION_REASON_LABELS[key]}
                    </span>
                  </th>
                  <td className="py-1.5 text-right tabular-nums text-gray-900">{currentCounts[key]}</td>
                  <td className="py-1.5 text-right tabular-nums text-gray-500">{previousCounts[key]}</td>
                  <td className="whitespace-nowrap py-1.5 text-right tabular-nums text-gray-700">
                    {deltaArrow(diff)} {formatDelta(currentCounts[key], previousCounts[key])}
                  </td>
                </tr>
              )
            })}
            <tr className="font-semibold">
              <th scope="row" className="py-1.5 text-left text-gray-900">합계</th>
              <td className="py-1.5 text-right tabular-nums text-gray-900">{currentTotal}</td>
              <td className="py-1.5 text-right tabular-nums text-gray-500">{previousTotal}</td>
              <td className="whitespace-nowrap py-1.5 text-right tabular-nums text-gray-900">
                {deltaArrow(currentTotal - previousTotal)} {formatDelta(currentTotal, previousTotal)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 이번 기간 삭제 매장 */}
      <div className="mt-4">
        <h3 className="mb-1.5 text-xs font-semibold text-gray-700">
          {data.current.label} 삭제 매장 {entries.length}곳
          {data.entriesTotal > data.entries.length && (
            <span className="ml-1 font-normal text-gray-400">(최근 {data.entries.length}건만 표시)</span>
          )}
        </h3>
        {entries.length === 0 ? (
          <p className="py-3 text-center text-xs text-gray-500">이 기간에 삭제된 매장이 없습니다</p>
        ) : (
          <>
            <ul className="divide-y divide-gray-100 text-xs">
              {visibleEntries.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900" title={entry.storeName}>
                      {entry.storeName}
                    </p>
                    <p className="truncate text-gray-500" title={entry.storeAddress}>
                      {entry.storeAddress}
                    </p>
                  </div>
                  <div className="min-w-0 max-w-[55%] text-right break-keep">
                    <p className="text-gray-700">{formatStoreDeletionReason(entry.reason, entry.reasonDetail)}</p>
                    <p className="text-gray-400">
                      {entry.deletedAt}
                      {entry.deletedByName && ` · ${entry.deletedByName}`}
                      {entry.restoredAt && ` · ${entry.restoredAt} 복구됨`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {entries.length > ENTRIES_PREVIEW && (
              <button
                type="button"
                onClick={() => setShowAllEntries((v) => !v)}
                className="mt-1 w-full rounded py-1.5 text-xs text-gray-500 hover:bg-gray-50"
              >
                {showAllEntries ? "접기" : `${entries.length - ENTRIES_PREVIEW}곳 더 보기`}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-md border border-gray-100 px-2.5 py-2">
      <p className="truncate text-[0.6875rem] text-gray-500" title={label}>
        {label}
      </p>
      <p className="text-base font-semibold text-gray-900">{value}</p>
      <p className="truncate text-[0.625rem] text-gray-400" title={sub}>
        {sub}
      </p>
    </div>
  )
}
