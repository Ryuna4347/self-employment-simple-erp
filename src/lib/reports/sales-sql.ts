import { Prisma } from "@/generated/prisma/client"
import { dateToKSTMidnight } from "@/lib/date-utils"
import { SALES_AMOUNT_CUTOVER_DATE } from "@/lib/sales-utils"

/**
 * 집계 SQL 공용 조각 (서버 전용)
 *
 * 대시보드·분석 API가 같은 매출 정의를 쓰도록 한곳에 모은다.
 * 쿼리에서 WorkRecord 별칭은 wr, RecordItem 별칭은 ri 로 써야 한다.
 */

/**
 * KST 변환식
 * date 컬럼은 timestamp without time zone(UTC 값)이므로
 * AT TIME ZONE 'UTC'로 먼저 UTC 해석 → AT TIME ZONE 'Asia/Seoul'로 KST 벽시계 값 변환
 */
export const KST_TZ = Prisma.raw("AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Seoul'")

const cutoverDate = dateToKSTMidnight(SALES_AMOUNT_CUTOVER_DATE)

/**
 * 매출 집계 기준 금액 식 (RecordItem 1행)
 *
 * 기준일(SALES_AMOUNT_CUTOVER_DATE) 이후 기록은 salesAmount(매출 원금),
 * 이전 기록은 salesAmount가 백필되지 않았으므로 amount(기존 방식)를 사용한다.
 * 수금 처리로 amount가 0/이월 이동되어도 기준일 이후 매출은 원래 날짜에 남는다.
 */
export const salesAmountExpr = Prisma.sql`CASE WHEN wr.date >= ${cutoverDate} THEN ri."salesAmount" ELSE ri.amount END`
