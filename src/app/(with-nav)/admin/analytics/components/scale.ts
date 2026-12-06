/**
 * 분석 화면 공용 색 단계·숫자 표기
 *
 * 크기(매출·방문 수)는 한 가지 색(파랑)의 연→진 5단계로 표시한다. 값 0은 중립 회색.
 * 무지개색·여러 색상을 쓰지 않아 색약 사용자도 "진할수록 많다"로 읽을 수 있다.
 */

/** 순차 5단계 (연 → 진) */
export const SEQUENTIAL_STEPS = ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"] as const

/** 값 0 (데이터 없음) */
export const ZERO_FILL = "#f4f4f5"

/** 배경 지역 (경기 지도의 서울·인천) */
export const BACKGROUND_FILL = "#d4d4d8"

/** 이 단계 이상은 흰 글자 (진한 배경) */
export const DARK_STEP_FROM = 3

/** 값 → 단계(0: 값 없음, 1~5). max 기준 균등 구간 */
export function stepOf(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  return Math.min(SEQUENTIAL_STEPS.length, Math.max(1, Math.ceil((value / max) * SEQUENTIAL_STEPS.length)))
}

/** 단계 → 채움색 */
export function fillOf(step: number): string {
  return step === 0 ? ZERO_FILL : SEQUENTIAL_STEPS[step - 1]
}

/** 금액 축약 ("1.2억", "3,450만", "8,000") */
export function formatWonShort(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1).replace(/\.0$/, "")}억`
  if (value >= 10_000) return `${Math.round(value / 10_000).toLocaleString()}만`
  return value.toLocaleString()
}

/** 금액 전체 표기 ("1,234,000원") */
export function formatWon(value: number): string {
  return `${value.toLocaleString()}원`
}
