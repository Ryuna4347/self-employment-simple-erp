/**
 * 관리자 분석 API(GET /api/admin/analytics) 응답 타입
 * API 라우트와 프론트 훅이 같은 타입을 import해 응답 shape 불일치를 막는다.
 */

import type { RegionArea } from "@/lib/region"
import type { StoreDeletionReason, StoreDeletionReasonKey } from "@/lib/store-deletion"

export type AnalyticsPeriod = "month" | "year"

/** 요일 인덱스: 0=월 … 6=일 (ISO 요일 - 1) */
export const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"] as const

export interface AnalyticsSummary {
  /** 방문(근무기록) 건수 */
  visits: number
  /** 매출 (salesAmount 기준, 기준일 이전은 amount). 대시보드 총매출과 같은 정의 */
  revenue: number
  /** 기간 내 방문한 매장 수 */
  visitedStores: number
  /** 활성 매장 수. 직원 필터가 있으면 그 직원 담당 매장 수 */
  activeStores: number
  /** 근무일수 연인원 (직원별 KST 날짜 중복 제거 후 합계) */
  workDays: number
}

export interface RegionStaffStat {
  userId: string
  name: string
  visits: number
  revenue: number
}

export interface RegionStoreStat {
  name: string
  visits: number
  revenue: number
}

export interface RegionStat {
  /**
   * "SEOUL:강남구" / "INCHEON:부평구" / "GYEONGGI:성남시" / "OTHER:부산"
   * 구·군·시 미분류 "SEOUL:" / "INCHEON:" / "GYEONGGI:", 판별 실패 "UNKNOWN:"
   * 서울·인천 전체 합산(metroTotals)은 "SEOUL:*" / "INCHEON:*"
   */
  key: string
  area: RegionArea
  /** 서울 자치구·인천 구·군·경기 시·군. 미분류·기타 시도·전체 합산은 null */
  district: string | null
  /** 기타 시도 약칭. area가 OTHER일 때만 */
  sido: string | null
  /** 표시 이름 ("서울 강남구", "경기 (시·군 미분류)", "부산", "서울 전체", "미분류") */
  label: string
  activeStores: number
  visitedStores: number
  visits: number
  /** 근무일수 연인원 (이 지역에서 근무한 직원별 날짜 수의 합) */
  workDays: number
  revenue: number
  /** 이 지역 방문 직원 (방문 건수 내림차순) */
  staff: RegionStaffStat[]
  /** 방문 많은 매장 상위 5 */
  topStores: RegionStoreStat[]
}

export interface StaffRegionStat {
  key: string
  label: string
  visits: number
  /** 이 지역에 방문한 날짜 수. 하루에 여러 지역을 돌 수 있어 지역끼리 더하면 직원 근무일수보다 클 수 있다 */
  workDays: number
  revenue: number
}

export interface StaffStat {
  userId: string
  name: string
  /** 삭제된 직원 (과거 근무기록 집계용) */
  isDeleted: boolean
  visits: number
  workDays: number
  revenue: number
  /** 방문 건수 내림차순 */
  regions: StaffRegionStat[]
}

/** 요일별 값 (길이 7, 0=월 … 6=일) */
export interface WeekdayValues {
  visits: number[]
  /** 그 요일에 근무한 날짜 수 (전체 행은 연인원) */
  workDays: number[]
  revenue: number[]
}

export interface StaffWeekdayStat extends WeekdayValues {
  userId: string
  name: string
  isDeleted: boolean
}

export interface AnalyticsData {
  /** 조회 범위 (KST, "YYYY-MM-DD") */
  range: { from: string; to: string }
  summary: AnalyticsSummary
  /**
   * 지역별 집계
   * 서울 25개 구·인천 11개 구·군·경기 31개 시군은 값이 0이어도 항상 포함.
   * 기타 시도(OTHER)·구·군·시 미분류·판별 실패(UNKNOWN) 행은 활성 매장 또는 방문이 있을 때만 포함
   */
  regions: RegionStat[]
  /**
   * 서울·인천 전체 합산 (수도권 지도의 서울·인천 한 칸). key "SEOUL:*" / "INCHEON:*", 항상 2개.
   * 구 미분류 포함. 근무일·방문 매장은 구별 값의 합이 아니라 도시 전체에서 중복 제거한 값
   */
  metroTotals: RegionStat[]
  /** 직원별 지역 근무 (방문 건수 내림차순) */
  staff: StaffStat[]
  weekdays: {
    /**
     * 조회 범위 중 오늘(KST)까지 각 요일이 나온 횟수. "요일 1회당 평균" 계산용.
     * 미래 기간은 0
     */
    occurrences: number[]
    total: WeekdayValues
    staff: StaffWeekdayStat[]
  }
}

// ─────────────────────────────────────────────────────────────────
// 매장 삭제 추이 (GET /api/admin/analytics/store-deletions)
// ─────────────────────────────────────────────────────────────────

/** 사유별 건수 (UNSPECIFIED = 사유 기록 없음, 기능 도입 전 삭제분) */
export type StoreDeletionCounts = Record<StoreDeletionReasonKey, number>

/** 추이 차트 한 달 */
export interface StoreDeletionTrendBucket {
  /** "YYYY-MM" (KST) */
  key: string
  year: number
  month: number
  /** 그 달에 일어난 삭제 (나중에 복구된 삭제 포함) */
  deleted: StoreDeletionCounts
  /** 그 달의 삭제 중 나중에 복구된 건 ("복구 제외" = deleted - restored) */
  restored: StoreDeletionCounts
  /** 아직 오지 않은 달 (KST 오늘 기준) */
  isFuture: boolean
}

/** 비교 기간(이번/이전) 한 칸 */
export interface StoreDeletionPeriodStat {
  /** "2026년 12월" / "2026년" */
  label: string
  /** 표·요약 카드용 짧은 라벨 "12월" / "2026년" */
  shortLabel: string
  /** 기간 내 삭제 (나중에 복구된 삭제 포함) */
  deleted: StoreDeletionCounts
  /** 기간 내 삭제 중 나중에 복구된 건 */
  restoredOfDeleted: StoreDeletionCounts
  /** 기간 내 일어난 복구 건수 (삭제 시점 무관) */
  restorations: number
}

/** 이번 기간 삭제 목록 1건 */
export interface StoreDeletionEntry {
  id: string
  storeName: string
  storeAddress: string
  /** null = 사유 기록 없음 */
  reason: StoreDeletionReason | null
  reasonDetail: string | null
  /** KST YYYY-MM-DD */
  deletedAt: string
  /** KST YYYY-MM-DD, 복구되지 않았으면 null */
  restoredAt: string | null
  deletedByName: string | null
}

export interface StoreDeletionAnalytics {
  /** 월별 추이: 월별 모드는 선택 월까지 최근 12개월, 연간 모드는 선택 연도 1~12월 */
  trend: StoreDeletionTrendBucket[]
  /** 선택 기간 (월별: 선택 월, 연간: 선택 연도) */
  current: StoreDeletionPeriodStat
  /** 이전 기간 (월별: 전월, 연간: 전년) */
  previous: StoreDeletionPeriodStat
  /** 선택 기간 삭제 목록 (최신순, 최대 RECENT_LIMIT건) */
  entries: StoreDeletionEntry[]
  /** 선택 기간 삭제 전체 건수 (entries가 잘렸는지 판단용) */
  entriesTotal: number
  /** 삭제 시각 기록이 없어 추이에서 빠진 이력 수 (deletedAt 도입 전 삭제분) */
  undatedCount: number
}
