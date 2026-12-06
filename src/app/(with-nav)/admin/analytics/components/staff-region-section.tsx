"use client"

import { useState } from "react"
import type { StaffStat } from "@/types/analytics"
import { formatWon, formatWonShort } from "./scale"

/** 직원 카드에 처음 보여줄 지역 수 */
const INITIAL_REGION_COUNT = 5

/**
 * 직원별 지역 근무 (방문 건수 / 근무일 / 매출)
 *
 * 지역별 근무일은 그 지역에 방문한 날짜 수라, 하루에 여러 지역을 돌면 지역끼리 더한 값이
 * 직원 근무일수보다 클 수 있다 (안내 문구로 표시).
 */
export function StaffRegionSection({ staff }: { staff: StaffStat[] }) {
  return (
    <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="staff-region-title">
      <h2 id="staff-region-title" className="mb-1 text-sm font-semibold text-gray-900">
        직원별 근무 지역
      </h2>
      <p className="mb-3 text-[0.6875rem] text-gray-400">
        막대는 직원 전체 방문 중 비중. 하루에 여러 지역을 돌면 지역별 근무일 합이 전체 근무일보다 클 수 있습니다.
      </p>

      {staff.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">이 기간에 근무기록이 없습니다</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {staff.map((s) => (
            <StaffCard key={s.userId} staff={s} />
          ))}
        </div>
      )}
    </section>
  )
}

function StaffCard({ staff }: { staff: StaffStat }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? staff.regions : staff.regions.slice(0, INITIAL_REGION_COUNT)
  const hiddenCount = staff.regions.length - INITIAL_REGION_COUNT

  return (
    <div className="rounded-lg border border-gray-200 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="truncate text-sm font-semibold text-gray-900">
          {staff.name}
          {staff.isDeleted && <span className="ml-1 text-xs font-normal text-gray-400">(삭제)</span>}
        </p>
        <p className="shrink-0 text-xs tabular-nums text-gray-600" title={formatWon(staff.revenue)}>
          방문 {staff.visits.toLocaleString()} · 근무 {staff.workDays}일 · {formatWonShort(staff.revenue)}
        </p>
      </div>

      <table className="w-full text-xs">
        <thead className="sr-only">
          <tr>
            <th scope="col">지역</th>
            <th scope="col">방문 비중</th>
            <th scope="col">방문</th>
            <th scope="col">근무일</th>
            <th scope="col">매출</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const share = staff.visits > 0 ? r.visits / staff.visits : 0
            return (
              <tr key={r.key}>
                <td className="w-[34%] max-w-0 truncate py-1 pr-2 text-gray-800" title={r.label}>
                  {r.label}
                </td>
                <td className="py-1 pr-2">
                  <div className="h-1.5 rounded-full bg-gray-100">
                    <div className="h-1.5 rounded-full bg-[#338ced]" style={{ width: `${share * 100}%` }} />
                  </div>
                </td>
                <td className="w-12 py-1 text-right tabular-nums text-gray-700">{Math.round(share * 100)}%</td>
                <td className="w-10 py-1 text-right tabular-nums text-gray-500">{r.workDays}일</td>
                <td className="w-14 py-1 text-right tabular-nums text-gray-900" title={formatWon(r.revenue)}>
                  {formatWonShort(r.revenue)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-xs text-gray-500 hover:text-gray-700"
          aria-expanded={expanded}
        >
          {expanded ? "접기" : `${hiddenCount}개 지역 더 보기`}
        </button>
      )}
    </div>
  )
}
