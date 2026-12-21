import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminRead, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { endOfMonthKST, startOfMonthKST, toKSTDateString } from "@/lib/date-utils"
import { STORE_DELETION_REASON_KEYS, type StoreDeletionReasonKey } from "@/lib/store-deletion"
import type {
  StoreDeletionAnalytics,
  StoreDeletionCounts,
  StoreDeletionPeriodStat,
  StoreDeletionTrendBucket,
} from "@/types/analytics"

const querySchema = z
  .object({
    period: z.enum(["month", "year"]).default("month"),
    year: z.coerce.number().int().min(2020).max(2100),
    month: z.coerce.number().int().min(1).max(12).optional(),
  })
  .refine((q) => q.period === "year" || q.month !== undefined, {
    message: "월별 조회에는 month가 필요합니다",
    path: ["month"],
  })

/** 선택 기간 삭제 목록 최대 건수 */
const ENTRIES_LIMIT = 100

const emptyCounts = (): StoreDeletionCounts =>
  Object.fromEntries(STORE_DELETION_REASON_KEYS.map((key) => [key, 0])) as StoreDeletionCounts

interface YearMonth {
  year: number
  month: number
}

/** (year, month)에서 offset개월 이동 */
function shiftMonth({ year, month }: YearMonth, offset: number): YearMonth {
  const index = year * 12 + (month - 1) + offset
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

const monthKey = ({ year, month }: YearMonth) => `${year}-${String(month).padStart(2, "0")}`

/**
 * GET /api/admin/analytics/store-deletions — 매장 삭제 추이·사유별 증감 (ADMIN, VIEWER)
 *
 * query: period=month|year, year, month(월별 필수)
 *
 * - 기준: `StoreDeletionLog` (삭제 1번 = 1줄). 복구된 삭제도 줄이 남아 있어 복구 포함/제외 둘 다 계산한다
 * - 월 구분: 삭제 시각의 KST 날짜
 * - 추이: 월별 모드는 선택 월까지 최근 12개월, 연간 모드는 선택 연도 1~12월
 * - 비교: 월별은 전월, 연간은 전년
 * - 직원 필터는 적용하지 않는다 (매장 단위 지표)
 */
export async function GET(request: NextRequest) {
  const authResult = await requireAdminRead()
  if (isErrorResponse(authResult)) return authResult

  const searchParams = request.nextUrl.searchParams
  const parsed = querySchema.safeParse({
    period: searchParams.get("period") ?? undefined,
    year: searchParams.get("year") ?? new Date().getFullYear(),
    month: searchParams.get("month") ?? undefined,
  })
  if (!parsed.success) {
    return ApiErrors.validationError(
      "입력값이 올바르지 않습니다",
      parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    )
  }
  const { period, year, month } = parsed.data

  try {
    // === 기간 계산 (KST) ===
    const trendMonths: YearMonth[] =
      period === "year"
        ? Array.from({ length: 12 }, (_, i) => ({ year, month: i + 1 }))
        : Array.from({ length: 12 }, (_, i) => shiftMonth({ year, month: month! }, i - 11))

    const currentStart = period === "year" ? startOfMonthKST(year, 1) : startOfMonthKST(year, month!)
    const currentEnd = period === "year" ? endOfMonthKST(year, 12) : endOfMonthKST(year, month!)
    const prevMonth = period === "month" ? shiftMonth({ year, month: month! }, -1) : null
    const previousStart = prevMonth ? startOfMonthKST(prevMonth.year, prevMonth.month) : startOfMonthKST(year - 1, 1)
    const previousEnd = prevMonth ? endOfMonthKST(prevMonth.year, prevMonth.month) : endOfMonthKST(year - 1, 12)

    const trendStart = startOfMonthKST(trendMonths[0].year, trendMonths[0].month)
    // 연간 모드의 전년은 추이 범위 밖이라 조회 범위를 넓힌다
    const fetchStart = previousStart < trendStart ? previousStart : trendStart

    const [logs, currentRestorations, previousRestorations, undatedCount] = await Promise.all([
      prisma.storeDeletionLog.findMany({
        where: { deletedAt: { gte: fetchStart, lte: currentEnd } },
        select: {
          id: true,
          storeNameSnapshot: true,
          storeAddressSnapshot: true,
          reason: true,
          reasonDetail: true,
          deletedAt: true,
          restoredAt: true,
          deletedBy: { select: { name: true } },
        },
        orderBy: { deletedAt: "desc" },
      }),
      prisma.storeDeletionLog.count({ where: { restoredAt: { gte: currentStart, lte: currentEnd } } }),
      prisma.storeDeletionLog.count({ where: { restoredAt: { gte: previousStart, lte: previousEnd } } }),
      prisma.storeDeletionLog.count({ where: { deletedAt: null } }),
    ])

    // === 집계 ===
    const todayMonth = toKSTDateString().slice(0, 7)
    const bucketMap = new Map<string, StoreDeletionTrendBucket>(
      trendMonths.map((ym) => {
        const key = monthKey(ym)
        return [
          key,
          { key, ...ym, deleted: emptyCounts(), restored: emptyCounts(), isFuture: key > todayMonth },
        ]
      }),
    )

    const makePeriod = (label: string, shortLabel: string, restorations: number): StoreDeletionPeriodStat => ({
      label,
      shortLabel,
      deleted: emptyCounts(),
      restoredOfDeleted: emptyCounts(),
      restorations,
    })
    const current = makePeriod(
      period === "year" ? `${year}년` : `${year}년 ${month}월`,
      period === "year" ? `${year}년` : `${month}월`,
      currentRestorations,
    )
    const previous = makePeriod(
      prevMonth ? `${prevMonth.year}년 ${prevMonth.month}월` : `${year - 1}년`,
      prevMonth ? `${prevMonth.month}월` : `${year - 1}년`,
      previousRestorations,
    )

    const entries: StoreDeletionAnalytics["entries"] = []
    let entriesTotal = 0

    for (const log of logs) {
      // where 조건상 deletedAt은 항상 있음
      if (!log.deletedAt) continue
      const reasonKey: StoreDeletionReasonKey = log.reason ?? "UNSPECIFIED"
      const isRestored = log.restoredAt !== null

      const bucket = bucketMap.get(toKSTDateString(log.deletedAt).slice(0, 7))
      if (bucket) {
        bucket.deleted[reasonKey] += 1
        if (isRestored) bucket.restored[reasonKey] += 1
      }

      const target =
        log.deletedAt >= currentStart && log.deletedAt <= currentEnd
          ? current
          : log.deletedAt >= previousStart && log.deletedAt <= previousEnd
            ? previous
            : null
      if (target) {
        target.deleted[reasonKey] += 1
        if (isRestored) target.restoredOfDeleted[reasonKey] += 1
      }

      if (target === current) {
        entriesTotal += 1
        if (entries.length < ENTRIES_LIMIT) {
          entries.push({
            id: log.id,
            storeName: log.storeNameSnapshot,
            storeAddress: log.storeAddressSnapshot,
            reason: log.reason,
            reasonDetail: log.reasonDetail,
            deletedAt: toKSTDateString(log.deletedAt),
            restoredAt: log.restoredAt ? toKSTDateString(log.restoredAt) : null,
            deletedByName: log.deletedBy?.name ?? null,
          })
        }
      }
    }

    const data: StoreDeletionAnalytics = {
      trend: trendMonths.map((ym) => bucketMap.get(monthKey(ym))!),
      current,
      previous,
      entries,
      entriesTotal,
      undatedCount,
    }
    return apiSuccess(data)
  } catch (error) {
    console.error("[/api/admin/analytics/store-deletions] GET error:", error)
    return ApiErrors.internalError("매장 삭제 추이를 불러오지 못했습니다")
  }
}
