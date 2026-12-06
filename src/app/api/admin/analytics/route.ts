import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdminRead, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { Prisma } from "@/generated/prisma/client"
import { startOfMonthKST, endOfMonthKST, toKSTDateString } from "@/lib/date-utils"
import { KST_TZ, salesAmountExpr } from "@/lib/reports/sales-sql"
import {
  GYEONGGI_DISTRICTS,
  INCHEON_DISTRICTS,
  SEOUL_DISTRICTS,
  regionKey,
  regionLabel,
  resolveRegion,
  type ResolvedRegion,
} from "@/lib/region"
import type {
  AnalyticsData,
  RegionStat,
  StaffRegionStat,
  StaffStat,
  StaffWeekdayStat,
  WeekdayValues,
} from "@/types/analytics"

const querySchema = z
  .object({
    period: z.enum(["month", "year"]).default("month"),
    year: z.coerce.number().int().min(2020).max(2100),
    month: z.coerce.number().int().min(1).max(12).optional(),
    userId: z.string().min(1).max(64).optional(),
  })
  .refine((q) => q.period === "year" || q.month !== undefined, {
    message: "월별 조회에는 month가 필요합니다",
    path: ["month"],
  })

/** 근무기록 1건 (품목 매출 합산) */
interface VisitRow {
  id: string
  userId: string
  storeId: string | null
  /** KST 날짜 "YYYY-MM-DD" */
  day: string
  /** ISO 요일 1(월)~7(일), KST 기준 */
  dow: number
  addressSnapshot: string | null
  storeAddress: string | null
  storeName: string | null
  revenue: bigint
}

/**
 * 방문 당시 주소(스냅샷)를 우선 쓰되, 스냅샷으로 구·시까지 판별되지 않으면 현재 매장 주소로 보완한다.
 * (스냅샷은 매장 삭제·이전에도 방문 장소를 보존하지만, 나중에 주소 검색으로 고친 매장은 현재 주소가 더 정확하다)
 */
function resolveVisitRegion(snapshot: string | null, current: string | null): ResolvedRegion {
  const fromSnapshot = resolveRegion(snapshot)
  const isComplete =
    fromSnapshot.area === "OTHER" ||
    ((fromSnapshot.area === "SEOUL" || fromSnapshot.area === "GYEONGGI") && fromSnapshot.district !== null)
  if (isComplete || !current) return fromSnapshot

  const fromCurrent = resolveRegion(current)
  return fromCurrent.area === "UNKNOWN" ? fromSnapshot : fromCurrent
}

const emptyWeekdays = (): WeekdayValues => ({
  visits: Array(7).fill(0),
  workDays: Array(7).fill(0),
  revenue: Array(7).fill(0),
})

/** [from, to] (KST 날짜 문자열) 중 각 요일(0=월 … 6=일)이 나온 횟수 */
function countWeekdayOccurrences(from: string, to: string): number[] {
  const counts = Array(7).fill(0)
  if (from > to) return counts
  const cursor = new Date(`${from}T00:00:00.000Z`)
  const end = new Date(`${to}T00:00:00.000Z`)
  while (cursor <= end) {
    counts[(cursor.getUTCDay() + 6) % 7] += 1
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return counts
}

interface RegionAccumulator {
  region: ResolvedRegion
  activeStores: number
  visitedStores: Set<string>
  visits: number
  workDays: Set<string>
  revenue: number
  staff: Map<string, { visits: number; revenue: number }>
  stores: Map<string, { name: string; visits: number; revenue: number }>
}

interface StaffAccumulator {
  days: Set<string>
  visits: number
  revenue: number
  regions: Map<string, { region: ResolvedRegion; visits: number; days: Set<string>; revenue: number }>
  weekdayVisits: number[]
  weekdayRevenue: number[]
  weekdayDays: Set<string>[]
}

/**
 * GET /api/admin/analytics — 지역·직원·요일 분석 (ADMIN, VIEWER)
 *
 * query: period=month|year, year, month(월별 필수), userId(선택, 방문 직원 필터)
 *
 * - 지역: 방문 당시 주소(storeAddressSnapshot → 현재 매장 주소 보완)로 서울 자치구/경기 시·군 판별
 * - 직원: WorkRecord.userId (실제 방문자)
 * - 매출: 대시보드와 같은 salesAmount 기준식 (기준일 이전은 amount)
 * - 요일·근무일: KST 기준
 */
export async function GET(request: NextRequest) {
  const authResult = await requireAdminRead()
  if (isErrorResponse(authResult)) return authResult

  const searchParams = request.nextUrl.searchParams
  const parsed = querySchema.safeParse({
    period: searchParams.get("period") ?? undefined,
    year: searchParams.get("year") ?? new Date().getFullYear(),
    month: searchParams.get("month") ?? undefined,
    userId: searchParams.get("userId") || undefined,
  })
  if (!parsed.success) {
    return ApiErrors.validationError(
      "입력값이 올바르지 않습니다",
      parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    )
  }
  const { period, year, month, userId } = parsed.data

  try {
    const dateStart = period === "month" && month ? startOfMonthKST(year, month) : startOfMonthKST(year, 1)
    const dateEnd = period === "month" && month ? endOfMonthKST(year, month) : endOfMonthKST(year, 12)
    const from = toKSTDateString(dateStart)
    const to = toKSTDateString(dateEnd)

    const userFilter = userId ? Prisma.sql`AND wr."userId" = ${userId}` : Prisma.empty

    const [visitRows, activeStores] = await Promise.all([
      prisma.$queryRaw<VisitRow[]>`
        SELECT wr.id,
               wr."userId",
               wr."storeId",
               to_char(wr.date ${KST_TZ}, 'YYYY-MM-DD') AS day,
               EXTRACT(ISODOW FROM wr.date ${KST_TZ})::int AS dow,
               NULLIF(TRIM(wr."storeAddressSnapshot"), '') AS "addressSnapshot",
               s.address AS "storeAddress",
               COALESCE(NULLIF(TRIM(wr."storeNameSnapshot"), ''), s.name) AS "storeName",
               COALESCE(SUM(${salesAmountExpr}), 0)::bigint AS revenue
        FROM "WorkRecord" wr
        LEFT JOIN "Store" s ON s.id = wr."storeId"
        LEFT JOIN "RecordItem" ri ON ri."workRecordId" = wr.id
        WHERE wr.date >= ${dateStart} AND wr.date <= ${dateEnd} ${userFilter}
        GROUP BY wr.id, s.address, s.name
      `,
      // 활성 매장 (직원 필터가 있으면 그 직원 담당 매장)
      prisma.store.findMany({
        where: { isDeleted: false, ...(userId ? { assignedUserId: userId } : {}) },
        select: { address: true },
      }),
    ])

    // === 지역 누적기: 서울 25·경기 31은 0이어도 항상 포함 ===
    const regionMap = new Map<string, RegionAccumulator>()
    const ensureRegion = (region: ResolvedRegion): RegionAccumulator => {
      const key = regionKey(region)
      let acc = regionMap.get(key)
      if (!acc) {
        acc = {
          region,
          activeStores: 0,
          visitedStores: new Set(),
          visits: 0,
          workDays: new Set(),
          revenue: 0,
          staff: new Map(),
          stores: new Map(),
        }
        regionMap.set(key, acc)
      }
      return acc
    }
    for (const district of SEOUL_DISTRICTS) ensureRegion({ area: "SEOUL", district, sido: null })
    for (const district of INCHEON_DISTRICTS) ensureRegion({ area: "INCHEON", district, sido: null })
    for (const district of GYEONGGI_DISTRICTS) ensureRegion({ area: "GYEONGGI", district, sido: null })

    // 서울·인천 전체 합산 누적기 (수도권 지도의 서울·인천 한 칸).
    // 구별 누적기와 따로 두어 근무일·방문 매장을 도시 전체에서 중복 제거
    const metroMap = new Map<"SEOUL" | "INCHEON", RegionAccumulator>(
      (["SEOUL", "INCHEON"] as const).map((area) => [
        area,
        {
          region: { area, district: null, sido: null },
          activeStores: 0,
          visitedStores: new Set(),
          visits: 0,
          workDays: new Set(),
          revenue: 0,
          staff: new Map(),
          stores: new Map(),
        },
      ]),
    )
    const metroOf = (region: ResolvedRegion) =>
      region.area === "SEOUL" || region.area === "INCHEON" ? metroMap.get(region.area) : undefined

    for (const store of activeStores) {
      const region = resolveRegion(store.address)
      ensureRegion(region).activeStores += 1
      const metro = metroOf(region)
      if (metro) metro.activeStores += 1
    }

    // === 방문 집계 ===
    const staffMap = new Map<string, StaffAccumulator>()
    const totalWeekdays = emptyWeekdays()
    const totalWeekdayDays: Set<string>[] = Array.from({ length: 7 }, () => new Set())
    const visitedStoreKeys = new Set<string>()
    const userDays = new Set<string>()
    let totalRevenue = 0

    for (const row of visitRows) {
      const revenue = Number(row.revenue)
      const weekday = row.dow - 1
      const region = resolveVisitRegion(row.addressSnapshot, row.storeAddress)
      const key = regionKey(region)
      // 매장 삭제로 storeId가 비워진 기록은 이름+주소로 매장을 구분
      const storeKey = row.storeId ?? `snapshot:${row.storeName ?? ""}|${row.addressSnapshot ?? ""}`
      const userDay = `${row.userId}|${row.day}`

      totalRevenue += revenue
      visitedStoreKeys.add(storeKey)
      userDays.add(userDay)

      // 지역 (구별 + 서울·인천 전체)
      for (const regionAcc of [ensureRegion(region), metroOf(region)]) {
        if (!regionAcc) continue
        regionAcc.visits += 1
        regionAcc.revenue += revenue
        regionAcc.visitedStores.add(storeKey)
        regionAcc.workDays.add(userDay)
        const regionStaff = regionAcc.staff.get(row.userId) ?? { visits: 0, revenue: 0 }
        regionStaff.visits += 1
        regionStaff.revenue += revenue
        regionAcc.staff.set(row.userId, regionStaff)
        const regionStore = regionAcc.stores.get(storeKey) ?? { name: row.storeName ?? "(이름 없음)", visits: 0, revenue: 0 }
        regionStore.visits += 1
        regionStore.revenue += revenue
        regionAcc.stores.set(storeKey, regionStore)
      }

      // 직원
      let staffAcc = staffMap.get(row.userId)
      if (!staffAcc) {
        staffAcc = {
          days: new Set(),
          visits: 0,
          revenue: 0,
          regions: new Map(),
          weekdayVisits: Array(7).fill(0),
          weekdayRevenue: Array(7).fill(0),
          weekdayDays: Array.from({ length: 7 }, () => new Set()),
        }
        staffMap.set(row.userId, staffAcc)
      }
      staffAcc.days.add(row.day)
      staffAcc.visits += 1
      staffAcc.revenue += revenue
      const staffRegion = staffAcc.regions.get(key) ?? { region, visits: 0, days: new Set<string>(), revenue: 0 }
      staffRegion.visits += 1
      staffRegion.days.add(row.day)
      staffRegion.revenue += revenue
      staffAcc.regions.set(key, staffRegion)
      staffAcc.weekdayVisits[weekday] += 1
      staffAcc.weekdayRevenue[weekday] += revenue
      staffAcc.weekdayDays[weekday].add(row.day)

      // 요일 전체
      totalWeekdays.visits[weekday] += 1
      totalWeekdays.revenue[weekday] += revenue
      totalWeekdayDays[weekday].add(userDay)
    }
    totalWeekdays.workDays = totalWeekdayDays.map((s) => s.size)

    // 직원 이름 (삭제 직원의 과거 기록도 집계하므로 isDeleted 필터 없이 조회)
    const users = await prisma.user.findMany({
      where: { id: { in: Array.from(staffMap.keys()) } },
      select: { id: true, name: true, isDeleted: true },
    })
    const userById = new Map(users.map((u) => [u.id, u]))
    const userName = (id: string) => userById.get(id)?.name ?? "(알 수 없음)"

    // === 응답 조립 ===
    const toRegionStat = (key: string, label: string, acc: RegionAccumulator): RegionStat => ({
      key,
      area: acc.region.area,
      district: acc.region.district,
      sido: acc.region.sido,
      label,
      activeStores: acc.activeStores,
      visitedStores: acc.visitedStores.size,
      visits: acc.visits,
      workDays: acc.workDays.size,
      revenue: acc.revenue,
      staff: Array.from(acc.staff.entries())
        .map(([id, s]) => ({ userId: id, name: userName(id), visits: s.visits, revenue: s.revenue }))
        .sort((a, b) => b.visits - a.visits || b.revenue - a.revenue),
      topStores: Array.from(acc.stores.values())
        .sort((a, b) => b.visits - a.visits || b.revenue - a.revenue)
        .slice(0, 5),
    })

    // 0으로 채운 수도권 구·군·시는 항상, 기타 시도·미분류는 값이 있을 때만
    const regions: RegionStat[] = Array.from(regionMap.entries())
      .filter(([, acc]) => acc.region.district !== null || acc.activeStores > 0 || acc.visits > 0)
      .map(([key, acc]) => toRegionStat(key, regionLabel(acc.region), acc))

    const metroTotals: RegionStat[] = Array.from(metroMap.entries()).map(([area, acc]) =>
      toRegionStat(`${area}:*`, area === "SEOUL" ? "서울 전체" : "인천 전체", acc),
    )

    const staffEntries = Array.from(staffMap.entries()).sort(
      ([, a], [, b]) => b.visits - a.visits || b.revenue - a.revenue,
    )

    const staff: StaffStat[] = staffEntries.map(([id, acc]) => ({
      userId: id,
      name: userName(id),
      isDeleted: userById.get(id)?.isDeleted ?? false,
      visits: acc.visits,
      workDays: acc.days.size,
      revenue: acc.revenue,
      regions: Array.from(acc.regions.entries())
        .map(
          ([key, r]): StaffRegionStat => ({
            key,
            label: regionLabel(r.region),
            visits: r.visits,
            workDays: r.days.size,
            revenue: r.revenue,
          }),
        )
        .sort((a, b) => b.visits - a.visits || b.revenue - a.revenue),
    }))

    const staffWeekdays: StaffWeekdayStat[] = staffEntries.map(([id, acc]) => ({
      userId: id,
      name: userName(id),
      isDeleted: userById.get(id)?.isDeleted ?? false,
      visits: acc.weekdayVisits,
      workDays: acc.weekdayDays.map((s) => s.size),
      revenue: acc.weekdayRevenue,
    }))

    // 요일 1회당 평균의 분모: 오늘(KST)까지 지난 요일 수
    const today = toKSTDateString()
    const occurrences = countWeekdayOccurrences(from, to < today ? to : today)

    const data: AnalyticsData = {
      range: { from, to },
      summary: {
        visits: visitRows.length,
        revenue: totalRevenue,
        visitedStores: visitedStoreKeys.size,
        activeStores: activeStores.length,
        workDays: userDays.size,
      },
      regions,
      metroTotals,
      staff,
      weekdays: { occurrences, total: totalWeekdays, staff: staffWeekdays },
    }
    return apiSuccess(data)
  } catch (error) {
    console.error("[/api/admin/analytics] GET error:", error)
    return ApiErrors.internalError("분석 데이터 조회 중 오류가 발생했습니다")
  }
}
