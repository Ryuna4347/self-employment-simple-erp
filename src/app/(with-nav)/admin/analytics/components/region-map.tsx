"use client"

import { useMemo, useState } from "react"
import { CAPITAL_MAP } from "./map-data/capital-map"
import { INCHEON_MAP } from "./map-data/incheon-map"
import { SEOUL_MAP } from "./map-data/seoul-map"
import type { RegionMapShape } from "./map-data/types"
import { fillOf, stepOf } from "./scale"

/** 수도권(경기 시·군 + 서울·인천 각 한 칸) / 서울 확대 / 인천 확대 */
export type MapView = "CAPITAL" | "SEOUL" | "INCHEON"

const MAPS: Record<MapView, RegionMapShape> = { CAPITAL: CAPITAL_MAP, SEOUL: SEOUL_MAP, INCHEON: INCHEON_MAP }

/** 라벨 글자 크기 (viewBox 단위, 지도 폭 600 기준) */
const LABEL_SIZE: Record<MapView, number> = { CAPITAL: 14, SEOUL: 17, INCHEON: 18 }

const ARIA_LABEL: Record<MapView, string> = {
  CAPITAL: "수도권 지도 (경기 시·군, 서울·인천은 전체 합산)",
  SEOUL: "서울 자치구 지도",
  INCHEON: "인천 구·군 지도",
}

interface RegionMapProps {
  view: MapView
  /** 지역 키(API regions[].key / metroTotals[].key) → 색칠 기준 값 */
  values: Map<string, number>
  max: number
  /** 툴팁 값 표기 */
  formatValue: (value: number) => string
  selectedKey: string | null
  onSelect: (key: string) => void
}

/** "강남구" → "강남", "성남시" → "성남". 두 글자 이름("중구")·"서울"·"인천"은 그대로 */
function shortName(name: string): string {
  return name.length > 2 && /[구시군]$/.test(name) ? name.slice(0, -1) : name
}

/** 라벨 배치 우선순위: 서울·인천 전체 → 나머지(값 큰 순) */
function labelPriority(key: string): number {
  return key.endsWith(":*") ? 0 : 1
}

/**
 * 지역 단계 구분도 (SVG)
 *
 * 경계 데이터는 map-data/*.ts (미리 변환한 path)라 실행 중 지도 라이브러리가 필요 없다.
 * 이 컴포넌트는 next/dynamic으로 지연 로드해 경계 데이터(약 100KB)를 초기 번들에서 뺀다.
 */
export function RegionMap({ view, values, max, formatValue, selectedKey, onSelect }: RegionMapProps) {
  const map = MAPS[view]
  const [hovered, setHovered] = useState<string | null>(null)
  const fontSize = LABEL_SIZE[view]

  // 라벨 겹침 제거: 선택 지역 → 우선순위 → 값 큰 지역 순으로 배치하고 이미 놓인 라벨과 겹치면 생략
  const visibleLabels = useMemo(() => {
    const ordered = [...map.regions].sort((a, b) => {
      if (a.key === selectedKey) return -1
      if (b.key === selectedKey) return 1
      return (
        labelPriority(a.key) - labelPriority(b.key) || (values.get(b.key) ?? 0) - (values.get(a.key) ?? 0)
      )
    })
    const placed: { x1: number; y1: number; x2: number; y2: number }[] = []
    const result = new Set<string>()
    for (const region of ordered) {
      if (!region.label) continue
      const width = shortName(region.name).length * fontSize * 0.95
      const box = {
        x1: region.label[0] - width / 2 - 2,
        y1: region.label[1] - fontSize / 2 - 2,
        x2: region.label[0] + width / 2 + 2,
        y2: region.label[1] + fontSize / 2 + 2,
      }
      if (placed.some((p) => box.x1 < p.x2 && box.x2 > p.x1 && box.y1 < p.y2 && box.y2 > p.y1)) continue
      placed.push(box)
      result.add(region.key)
    }
    return result
  }, [map, values, selectedKey, fontSize])

  const focusKey = hovered ?? selectedKey
  const focusShape = focusKey ? map.regions.find((r) => r.key === focusKey) : undefined
  const selectedShape = map.regions.find((r) => r.key === selectedKey)

  return (
    <div className="relative">
      {/* 호버/선택 지역 값 (터치 기기는 선택 시 표시) */}
      <div className="pointer-events-none absolute left-2 top-2 z-10 min-h-[2.25rem] rounded-md bg-white/90 px-2.5 py-1.5 text-xs shadow-sm">
        {focusShape ? (
          <>
            <p className="font-semibold text-gray-900">
              {focusShape.name}
              {focusShape.key.endsWith(":*") && <span className="ml-1 font-normal text-gray-500">전체</span>}
            </p>
            <p className="text-gray-600">{formatValue(values.get(focusShape.key) ?? 0)}</p>
          </>
        ) : (
          <p className="text-gray-500">
            {view === "CAPITAL" ? "서울·인천을 누르면 구 단위로 확대" : "지역을 눌러 상세 보기"}
          </p>
        )}
      </div>

      <svg viewBox={map.viewBox} className="h-auto w-full select-none" role="group" aria-label={ARIA_LABEL[view]}>
        {map.regions.map((region) => {
          const value = values.get(region.key) ?? 0
          const isMetro = region.key.endsWith(":*")
          return (
            <path
              key={region.key}
              d={region.d}
              fill={fillOf(stepOf(value, max))}
              stroke="#ffffff"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="cursor-pointer outline-none transition-opacity hover:opacity-85 focus-visible:opacity-85"
              role="button"
              tabIndex={0}
              aria-label={`${region.name}${isMetro ? " 전체 (누르면 확대)" : ""} ${formatValue(value)}`}
              aria-pressed={selectedKey === region.key}
              onClick={() => onSelect(region.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onSelect(region.key)
                }
              }}
              onMouseEnter={() => setHovered(region.key)}
              onMouseLeave={() => setHovered((prev) => (prev === region.key ? null : prev))}
            />
          )
        })}

        {/* 선택 지역 외곽선 (맨 위에 다시 그림) */}
        {selectedShape && (
          <path
            d={selectedShape.d}
            fill="none"
            stroke="#18181b"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}

        {/* 라벨 */}
        <g pointerEvents="none" fontSize={fontSize} textAnchor="middle" dominantBaseline="central">
          {map.regions.map((region) =>
            region.label && visibleLabels.has(region.key) ? (
              <text
                key={`label-${region.key}`}
                x={region.label[0]}
                y={region.label[1]}
                fill="#18181b"
                stroke="#ffffff"
                strokeWidth={3}
                strokeLinejoin="round"
                paintOrder="stroke"
                fontWeight={region.key === selectedKey || region.key.endsWith(":*") ? 700 : 500}
              >
                {shortName(region.name)}
              </text>
            ) : null,
          )}
        </g>
      </svg>
    </div>
  )
}
