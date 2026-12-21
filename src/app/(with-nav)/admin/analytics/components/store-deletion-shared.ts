/**
 * 매장 삭제 추이 섹션·상세 모달 공용 (색·집계·표기)
 */

import { STORE_DELETION_REASON_KEYS, type StoreDeletionReasonKey } from "@/lib/store-deletion"
import type { StoreDeletionCounts } from "@/types/analytics"

/** 복구 포함 = 기간 내 모든 삭제, 복구 제외 = 그중 나중에 복구된 삭제를 뺌 */
export type StoreDeletionMode = "include" | "exclude"

export const STORE_DELETION_MODES: { value: StoreDeletionMode; label: string }[] = [
  { value: "include", label: "복구 포함" },
  { value: "exclude", label: "복구 제외" },
]

/**
 * 사유 색 (분류 = 범주형, 고정 순서). 기록 없음은 범주가 아니라 중립 회색.
 * 4색은 인접 쌍 색각 이상 구분(ΔE ≥ 8)을 검증한 팔레트. 흰 배경 대비가 3:1 미만인 색이 있어
 * 막대 툴팁과 상세 모달의 사유별 표로 숫자를 함께 보여준다.
 */
export const REASON_COLORS: Record<StoreDeletionReasonKey, string> = {
  CLOSED: "#257de0",
  STORE_REASON: "#f47230",
  TRANSFERRED: "#00b894",
  OTHER: "#f2a600",
  UNSPECIFIED: "#a1a1aa",
}

/** 모드에 따른 사유별 건수 (복구 제외 = 삭제 - 그중 복구된 건) */
export function countsFor(
  deleted: StoreDeletionCounts,
  restored: StoreDeletionCounts,
  mode: StoreDeletionMode,
): StoreDeletionCounts {
  if (mode === "include") return deleted
  return Object.fromEntries(
    STORE_DELETION_REASON_KEYS.map((key) => [key, deleted[key] - restored[key]]),
  ) as StoreDeletionCounts
}

export const sumCounts = (counts: StoreDeletionCounts) =>
  STORE_DELETION_REASON_KEYS.reduce((sum, key) => sum + counts[key], 0)

/** 범례·표에 보일 사유 (기록 없음은 값이 있을 때만) */
export function visibleReasonKeys(...countsList: StoreDeletionCounts[]): StoreDeletionReasonKey[] {
  const hasUnspecified = countsList.some((counts) => counts.UNSPECIFIED > 0)
  return STORE_DELETION_REASON_KEYS.filter((key) => key !== "UNSPECIFIED" || hasUnspecified)
}

/** 증감 표기 ("+2 (50%)", "−1", "0"). withRate=false면 비율 생략 (좁은 칸용) */
export function formatDelta(current: number, previous: number, withRate = true): string {
  const diff = current - previous
  if (diff === 0) return "0"
  const sign = diff > 0 ? "+" : "−"
  const rate = withRate && previous > 0 ? ` (${Math.round((Math.abs(diff) / previous) * 100)}%)` : ""
  return `${sign}${Math.abs(diff)}${rate}`
}

export const deltaArrow = (diff: number) => (diff > 0 ? "▲" : diff < 0 ? "▼" : "")
