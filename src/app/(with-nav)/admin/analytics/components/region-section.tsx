"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { RegionStat } from "@/types/analytics"
import type { MapView } from "./region-map"
import { SegmentedControl } from "./segmented-control"
import { SEQUENTIAL_STEPS, ZERO_FILL, fillOf, formatWon, formatWonShort, stepOf } from "./scale"

// 지도(경계 path 약 100KB)는 초기 번들에서 분리하고, 마운트 직후 미리 받아 데이터 조회와 병렬로 내려받는다
// 로더는 next/dynamic과 미리 받기에서 함께 써야 같은 청크를 재사용한다
const loadRegionMap = () => import("./region-map")
const RegionMap = dynamic(() => loadRegionMap().then((m) => m.RegionMap), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[6/6] w-full items-center justify-center">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  ),
})

type Metric = "revenue" | "visits" | "activeStores"

const METRICS: { value: Metric; label: string }[] = [
  { value: "revenue", label: "매출" },
  { value: "visits", label: "방문" },
  { value: "activeStores", label: "매장 수" },
]

/** 확대 지도 (서울·인천) */
type ZoomView = Exclude<MapView, "CAPITAL">

const ZOOM_NAME: Record<ZoomView, string> = { SEOUL: "서울", INCHEON: "인천" }

/** 서울·인천 전체 칸 키 → 확대 지도 */
function zoomTarget(key: string): ZoomView | null {
  if (key === "SEOUL:*") return "SEOUL"
  if (key === "INCHEON:*") return "INCHEON"
  return null
}

/** 지도 밖 지역 정렬 순서: 수도권 구·군·시 미분류 → 기타 시도 → 판별 실패 */
const OUTSIDE_ORDER: Record<RegionStat["area"], number> = { SEOUL: 0, INCHEON: 1, GYEONGGI: 2, OTHER: 3, UNKNOWN: 4 }

function formatMetric(value: number, metric: Metric): string {
  if (metric === "revenue") return formatWon(value)
  if (metric === "visits") return `방문 ${value.toLocaleString()}건`
  return `매장 ${value.toLocaleString()}곳`
}

function formatMetricShort(value: number, metric: Metric): string {
  if (metric === "revenue") return formatWonShort(value)
  return value.toLocaleString()
}

interface RegionSectionProps {
  regions: RegionStat[]
  /** 서울·인천 전체 합산 ("SEOUL:*", "INCHEON:*") */
  metroTotals: RegionStat[]
  /** 직원 필터 적용 여부 (매장 수 설명 문구용) */
  isStaffFiltered: boolean
}

/**
 * 지역별 매장·매출
 *
 * 수도권 지도(경기 시·군 + 서울·인천은 전체 합산 한 칸씩)에서 시작하고,
 * 서울·인천을 누르면 그 도시 구·군 지도로 확대한다. 수도권 밖 시도는 "지도 밖 지역" 목록.
 */
export function RegionSection({ regions, metroTotals, isStaffFiltered }: RegionSectionProps) {
  const [view, setView] = useState<MapView>("CAPITAL")
  const [metric, setMetric] = useState<Metric>("revenue")
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [showEmpty, setShowEmpty] = useState(false)

  useEffect(() => {
    loadRegionMap().catch(() => {})
  }, [])

  // 현재 지도에 칠할 지역
  const mapRegions = useMemo(() => {
    if (view === "CAPITAL") {
      return [...metroTotals, ...regions.filter((r) => r.area === "GYEONGGI" && r.district !== null)]
    }
    return regions.filter((r) => r.area === view && r.district !== null)
  }, [regions, metroTotals, view])

  const values = useMemo(() => new Map(mapRegions.map((r) => [r.key, r[metric]])), [mapRegions, metric])
  const max = useMemo(() => Math.max(0, ...mapRegions.map((r) => r[metric])), [mapRegions, metric])

  const sorted = useMemo(
    () => [...mapRegions].sort((a, b) => b[metric] - a[metric] || a.label.localeCompare(b.label, "ko")),
    [mapRegions, metric],
  )
  const nonEmpty = sorted.filter((r) => r.activeStores > 0 || r.visits > 0)
  const empty = sorted.filter((r) => r.activeStores === 0 && r.visits === 0)

  // 지도 밖 지역: 수도권 구·군·시 미분류, 수도권 밖 시도, 판별 실패
  const outside = useMemo(
    () =>
      regions
        .filter((r) => r.district === null)
        .sort((a, b) => OUTSIDE_ORDER[a.area] - OUTSIDE_ORDER[b.area] || b.visits - a.visits),
    [regions],
  )
  const hasUnclassified = outside.some((r) => r.area !== "OTHER")

  const selected = [...metroTotals, ...regions].find((r) => r.key === selectedKey) ?? null

  const handleSelect = (key: string) => {
    const target = zoomTarget(key)
    if (target) {
      // 서울·인천: 구·군 지도로 확대하고 상세에는 도시 전체 합산
      setView(target)
      setSelectedKey(key)
      setShowEmpty(false)
      return
    }
    setSelectedKey((prev) => (prev === key ? null : key))
  }

  const handleBack = () => {
    // 수도권으로 돌아가면 방금 본 도시 칸을 선택 상태로 둔다
    if (view !== "CAPITAL") setSelectedKey(`${view}:*`)
    setView("CAPITAL")
    setShowEmpty(false)
  }

  const rowName = (r: RegionStat) => (view === "CAPITAL" ? r.label : r.district ?? r.label)

  return (
    <section className="mb-6 rounded-lg bg-white p-4 shadow-sm" aria-labelledby="region-section-title">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="region-section-title" className="text-sm font-semibold text-gray-900">
          지역별 매장·매출
        </h2>
        {/* 위치 표시 */}
        <nav aria-label="지도 위치" className="mr-auto flex items-center gap-1 text-xs text-gray-500">
          {view === "CAPITAL" ? (
            <span className="font-medium text-gray-700">수도권</span>
          ) : (
            <>
              <Button variant="ghost" size="sm" className="h-7 gap-0.5 px-1.5 text-xs" onClick={handleBack}>
                <ChevronLeft className="size-3.5" />
                수도권
              </Button>
              <ChevronRight className="size-3 text-gray-300" aria-hidden="true" />
              <span className="font-medium text-gray-700" aria-current="page">
                {ZOOM_NAME[view]}
              </span>
            </>
          )}
        </nav>
        <SegmentedControl options={METRICS} value={metric} onChange={setMetric} ariaLabel="지도 색 기준" />
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* 지도 + 범례 */}
        <div>
          <RegionMap
            view={view}
            values={values}
            max={max}
            formatValue={(v) => formatMetric(v, metric)}
            selectedKey={selectedKey}
            onSelect={handleSelect}
          />
          <Legend max={max} metric={metric} />
          <p className="mt-1 text-[0.625rem] text-gray-400">
            {view === "CAPITAL" && "서울·인천은 전체 합산(누르면 구·군 단위로 확대). "}
            {view !== "SEOUL" && "옹진군 서해5도(백령·대청·연평)는 지도에서 생략. "}
            경계: 통계청 SGIS(공공누리 제1유형) · vuski/admdongkor (CC BY 4.0)
          </p>
        </div>

        {/* 목록 */}
        <div className="min-w-0">
          {nonEmpty.length > 0 ? (
            <RegionTable
              rows={nonEmpty}
              metric={metric}
              max={max}
              selectedKey={selectedKey}
              onSelect={handleSelect}
              rowName={rowName}
              isStaffFiltered={isStaffFiltered}
            />
          ) : (
            <p className="py-6 text-center text-sm text-gray-500">
              이 기간에 {view === "CAPITAL" ? "수도권" : ZOOM_NAME[view]} 매장·방문이 없습니다
            </p>
          )}
          {empty.length > 0 && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setShowEmpty((v) => !v)}
                className="text-xs text-gray-500 hover:text-gray-700"
                aria-expanded={showEmpty}
              >
                {showEmpty ? "값 없는 지역 접기" : `값 없는 지역 ${empty.length}곳 보기`}
              </button>
              {showEmpty && (
                <p className="mt-1 text-xs leading-relaxed text-gray-400">{empty.map(rowName).join(", ")}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 지도 밖 지역 (수도권 밖 시도, 주소로 구·군·시를 알 수 없는 경우) */}
      {outside.length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          <p className="mb-2 text-xs font-medium text-gray-600">지도 밖 지역</p>
          <div className="flex flex-wrap gap-2">
            {outside.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => handleSelect(r.key)}
                aria-pressed={selectedKey === r.key}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition-colors",
                  selectedKey === r.key
                    ? "border-gray-900 bg-gray-900 text-white"
                    : "border-gray-200 text-gray-700 hover:bg-gray-50",
                )}
              >
                {r.label} · 방문 {r.visits.toLocaleString()} · 매장 {r.activeStores.toLocaleString()}
              </button>
            ))}
          </div>
          {hasUnclassified && (
            <p className="mt-2 text-[0.6875rem] text-gray-400">
              미분류는 주소에서 시도·구·시를 알 수 없는 경우입니다. 매장 주소를 &quot;주소 검색&quot;으로 다시 저장하면 분류됩니다.
              서울·인천 구 미분류는 도시 전체 합산에는 포함됩니다.
            </p>
          )}
        </div>
      )}

      {selected && <RegionDetail region={selected} onClose={() => setSelectedKey(null)} />}
    </section>
  )
}

/** 색 단계 범례 (최댓값 기준 균등 5단계) */
function Legend({ max, metric }: { max: number; metric: Metric }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-gray-600" aria-label="색 범례">
      <span className="flex items-center gap-1">
        <span className="inline-block size-3 rounded-sm border border-gray-200" style={{ background: ZERO_FILL }} />
        없음
      </span>
      {max > 0 && (
        <span className="flex items-center gap-1">
          적음
          <span className="inline-flex gap-0.5" aria-hidden="true">
            {SEQUENTIAL_STEPS.map((color) => (
              <span key={color} className="inline-block size-3 rounded-sm" style={{ background: color }} />
            ))}
          </span>
          많음 (최대 {formatMetricShort(max, metric)})
        </span>
      )}
    </div>
  )
}

/** 지역 목록 (지표 내림차순) */
function RegionTable({
  rows,
  metric,
  max,
  selectedKey,
  onSelect,
  rowName,
  isStaffFiltered,
}: {
  rows: RegionStat[]
  metric: Metric
  max: number
  selectedKey: string | null
  onSelect: (key: string) => void
  rowName: (r: RegionStat) => string
  isStaffFiltered: boolean
}) {
  return (
    <div className="max-h-[420px] overflow-y-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-white text-gray-500">
          <tr className="border-b border-gray-100">
            <th scope="col" className="py-1.5 text-left font-medium">지역</th>
            <th scope="col" className="py-1.5 text-right font-medium">매장</th>
            <th scope="col" className="py-1.5 text-right font-medium">방문</th>
            <th scope="col" className="py-1.5 text-right font-medium">매출</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isSelected = selectedKey === r.key
            const zoomable = zoomTarget(r.key) !== null
            return (
              <tr
                key={r.key}
                onClick={() => onSelect(r.key)}
                className={cn(
                  "cursor-pointer border-b border-gray-50 hover:bg-gray-50",
                  isSelected && "bg-blue-50 hover:bg-blue-50",
                )}
                aria-selected={isSelected}
              >
                <td className="py-1.5">
                  <button
                    type="button"
                    className="flex items-center gap-1.5 text-left font-medium text-gray-900"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelect(r.key)
                    }}
                  >
                    <span
                      className="inline-block size-2.5 shrink-0 rounded-sm"
                      style={{ background: fillOf(stepOf(r[metric], max)) }}
                      aria-hidden="true"
                    />
                    {rowName(r)}
                    {zoomable && <ChevronRight className="size-3 text-gray-400" aria-label="확대" />}
                  </button>
                </td>
                <td className="py-1.5 text-right tabular-nums text-gray-700">
                  {r.activeStores}
                  <span className="text-gray-400"> / {r.visitedStores}</span>
                </td>
                <td className="py-1.5 text-right tabular-nums text-gray-700">{r.visits.toLocaleString()}</td>
                <td className="py-1.5 text-right tabular-nums text-gray-900">{formatWonShort(r.revenue)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[0.625rem] text-gray-400">
        매장 = {isStaffFiltered ? "담당 매장" : "활성 매장"} / 기간 내 방문 매장
      </p>
    </div>
  )
}

/** 선택 지역 상세 */
function RegionDetail({ region, onClose }: { region: RegionStat; onClose: () => void }) {
  const staffMax = Math.max(1, ...region.staff.map((s) => s.visits))
  return (
    <div className="mt-4 rounded-lg border border-gray-200 p-3" aria-live="polite">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-900">{region.label}</p>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="상세 닫기">
          <X className="size-4" />
        </button>
      </div>

      <dl className="mb-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
        <Stat label="활성 매장" value={`${region.activeStores}곳`} />
        <Stat label="방문 매장" value={`${region.visitedStores}곳`} />
        <Stat label="방문" value={`${region.visits.toLocaleString()}건`} />
        <Stat label="근무일(연인원)" value={`${region.workDays.toLocaleString()}일`} />
        <Stat label="매출" value={formatWonShort(region.revenue)} title={formatWon(region.revenue)} />
      </dl>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-600">직원별 방문</p>
          {region.staff.length === 0 ? (
            <p className="text-xs text-gray-400">방문 없음</p>
          ) : (
            <ul className="space-y-1.5">
              {region.staff.map((s) => (
                <li key={s.userId} className="text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="truncate text-gray-800">{s.name}</span>
                    <span className="shrink-0 tabular-nums text-gray-600">
                      {s.visits}건 · {formatWonShort(s.revenue)}
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 rounded-full bg-gray-100">
                    <div className="h-1.5 rounded-full bg-[#338ced]" style={{ width: `${(s.visits / staffMax) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-600">방문 많은 매장</p>
          {region.topStores.length === 0 ? (
            <p className="text-xs text-gray-400">방문 없음</p>
          ) : (
            <ol className="space-y-1">
              {region.topStores.map((s, i) => (
                <li key={`${s.name}-${i}`} className="flex justify-between gap-2 text-xs">
                  <span className="truncate text-gray-800">
                    <span className="mr-1 text-gray-400">{i + 1}</span>
                    {s.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-gray-600">
                    {s.visits}건 · {formatWonShort(s.revenue)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="rounded-md bg-gray-50 px-2 py-1.5">
      <dt className="text-[0.625rem] text-gray-500">{label}</dt>
      <dd className="text-sm font-semibold text-gray-900" title={title}>
        {value}
      </dd>
    </div>
  )
}
