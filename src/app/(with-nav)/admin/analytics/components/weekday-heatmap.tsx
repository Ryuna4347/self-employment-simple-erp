"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { WEEKDAY_LABELS, type AnalyticsData, type WeekdayValues } from "@/types/analytics"
import { SegmentedControl } from "./segmented-control"
import { DARK_STEP_FROM, fillOf, formatWon, formatWonShort, stepOf } from "./scale"

type Measure = "visits" | "workDays" | "revenue"
type Mode = "sum" | "avg"

const MEASURES: { value: Measure; label: string }[] = [
  { value: "visits", label: "방문" },
  { value: "workDays", label: "근무일" },
  { value: "revenue", label: "매출" },
]

const MODES: { value: Mode; label: string }[] = [
  { value: "sum", label: "합계" },
  { value: "avg", label: "요일 1회당" },
]

interface Row {
  key: string
  name: string
  isTotal: boolean
  values: WeekdayValues
}

/**
 * 셀 값 계산
 * - 합계: 그대로
 * - 요일 1회당: 기간 중 오늘까지 그 요일이 나온 횟수로 나눔. 그 요일이 아직 없으면 null
 */
function cellValue(row: Row, measure: Measure, mode: Mode, weekday: number, occurrences: number[]): number | null {
  const raw = row.values[measure][weekday]
  if (mode === "sum") return raw
  const count = occurrences[weekday]
  return count > 0 ? raw / count : null
}

/** 셀 표시 문자열 */
function formatCell(value: number | null, measure: Measure, mode: Mode, isTotal: boolean): string {
  if (value === null) return "-"
  if (measure === "revenue") return formatWonShort(Math.round(value))
  if (mode === "sum") return value.toLocaleString()
  // 요일 1회당 근무일: 직원 행은 근무 비율(그 요일에 일한 비율), 전체 행은 평균 근무 인원
  if (measure === "workDays") return isTotal ? `${value.toFixed(1)}명` : `${Math.round(value * 100)}%`
  return value.toFixed(1)
}

/** 셀 설명 (title/aria) */
function describeCell(value: number | null, measure: Measure, mode: Mode, isTotal: boolean): string {
  if (value === null) return "아직 해당 요일 없음"
  if (measure === "revenue") return mode === "sum" ? formatWon(value) : `요일 1회당 ${formatWon(Math.round(value))}`
  if (measure === "visits") return mode === "sum" ? `방문 ${value}건` : `요일 1회당 방문 ${value.toFixed(1)}건`
  if (mode === "sum") return isTotal ? `근무 연인원 ${value}일` : `근무 ${value}일`
  return isTotal ? `평균 근무 인원 ${value.toFixed(1)}명` : `근무 비율 ${Math.round(value * 100)}%`
}

/**
 * 직원 × 요일 히트맵 (KST 요일)
 *
 * 색은 행(직원)마다 그 행의 최댓값 기준 → 직원별로 "어느 요일에 많이 일하는지"를 비교하기 쉽다.
 */
export function WeekdayHeatmap({ weekdays }: { weekdays: AnalyticsData["weekdays"] }) {
  const [measure, setMeasure] = useState<Measure>("visits")
  const [mode, setMode] = useState<Mode>("sum")

  const rows: Row[] = [
    { key: "total", name: "전체", isTotal: true, values: weekdays.total },
    ...weekdays.staff.map((s) => ({
      key: s.userId,
      name: s.isDeleted ? `${s.name} (삭제)` : s.name,
      isTotal: false,
      values: s,
    })),
  ]

  return (
    <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="weekday-title">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h2 id="weekday-title" className="mr-auto text-sm font-semibold text-gray-900">
          요일별 근무
        </h2>
        <SegmentedControl options={MEASURES} value={measure} onChange={setMeasure} ariaLabel="지표" />
        <SegmentedControl options={MODES} value={mode} onChange={setMode} ariaLabel="합계 또는 평균" />
      </div>
      <p className="mb-3 text-[0.6875rem] text-gray-400">
        색은 행마다 가장 큰 값 기준.
        {mode === "avg" && " 요일 1회당 = 기간 중 오늘까지 지난 그 요일 수로 나눈 값 (근무일: 직원은 근무 비율, 전체는 평균 근무 인원)."}
      </p>

      {weekdays.staff.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">이 기간에 근무기록이 없습니다</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th scope="col" className="w-24 text-left font-medium text-gray-500">
                  <span className="sr-only">직원</span>
                </th>
                {WEEKDAY_LABELS.map((label, i) => (
                  <th
                    key={label}
                    scope="col"
                    className={cn("py-1 font-medium", i === 5 ? "text-blue-600" : i === 6 ? "text-red-500" : "text-gray-500")}
                  >
                    {label}
                    {mode === "avg" && (
                      <span className="block text-[0.625rem] font-normal text-gray-400">
                        {weekdays.occurrences[i]}회
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const cells = WEEKDAY_LABELS.map((_, i) => cellValue(row, measure, mode, i, weekdays.occurrences))
                const rowMax = Math.max(0, ...cells.map((v) => v ?? 0))
                return (
                  <tr key={row.key}>
                    <th
                      scope="row"
                      className={cn(
                        "max-w-24 truncate pr-2 text-left font-medium",
                        row.isTotal ? "text-gray-900" : "text-gray-700",
                      )}
                      title={row.name}
                    >
                      {row.name}
                    </th>
                    {cells.map((value, i) => {
                      const step = stepOf(value ?? 0, rowMax)
                      return (
                        <td
                          key={i}
                          className={cn(
                            "h-9 rounded text-center tabular-nums",
                            step >= DARK_STEP_FROM ? "text-white" : "text-gray-800",
                            value === null && "text-gray-300",
                          )}
                          style={{ background: fillOf(step) }}
                          title={`${row.name} ${WEEKDAY_LABELS[i]}요일: ${describeCell(value, measure, mode, row.isTotal)}`}
                        >
                          {formatCell(value, measure, mode, row.isTotal)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
