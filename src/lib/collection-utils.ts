import { format } from "date-fns"
import { toKSTLocal } from "@/lib/date-utils"
import { CARRYOVER_ITEM_PREFIX } from "@/lib/sales-utils"
import { Prisma, type PrismaClient } from "@/generated/prisma/client"

type TransactionClient = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0]

/**
 * 일반 사용자(비 ADMIN)가 근무기록을 직접 수금처리할 수 있는 기한.
 * max(createdAt, date) 기준 2일(48시간). 기한이 지나면 수금 확인 요청만 가능.
 */
export const DIRECT_COLLECT_WINDOW_MS = 2 * 24 * 60 * 60 * 1000

/** 다른 요청이 먼저 처리해 더 이상 수금할 수 없는 경우 (트랜잭션 전체 롤백용) */
export class CollectionConflictError extends Error {}

/**
 * 이월 수금 통합 처리
 * - 대상 기록을 행 잠금으로 선점한 뒤 UNCOLLECTED인 것만 처리 (동시 승인·일괄 수금 시 이월 금액 중복 방지)
 * - 날짜 ASC 정렬
 * - 마지막 건 제외 모든 RecordItem.amount → 0 (salesAmount는 유지)
 * - 마지막 건에 "이월 수금" 항목 추가 (누적 금액, salesAmount = 0)
 * - 전체 COLLECTED 처리
 */
export async function consolidateAndCollect(
  tx: TransactionClient,
  workRecordIds: string[],
  collectedByUserId: string,
  collectedAt: Date,
) {
  if (workRecordIds.length === 0) {
    return { updatedCount: 0, accumulatedAmount: 0 }
  }

  // 1. UNCOLLECTED 레코드만 행 잠금으로 선점
  // 같은 기록을 동시에 처리하면 나중 트랜잭션은 여기서 기다렸다가, 이미 COLLECTED가 된 기록을 제외한다.
  // (id 순서로 잠가 겹치는 기록 묶음끼리 교착 상태가 되지 않도록 함)
  const claimed = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "WorkRecord"
    WHERE id IN (${Prisma.join(workRecordIds)}) AND "collectionStatus" = 'UNCOLLECTED'
    ORDER BY id
    FOR UPDATE
  `

  if (claimed.length === 0) {
    return { updatedCount: 0, accumulatedAmount: 0 }
  }

  // 잠근 뒤에 품목을 읽어야 최신 금액으로 계산된다 (날짜 ASC 정렬)
  const sortedRecords = await tx.workRecord.findMany({
    where: { id: { in: claimed.map((r) => r.id) } },
    include: { items: true },
    orderBy: { date: "asc" },
  })

  const lastRecord = sortedRecords[sortedRecords.length - 1]

  // 2. 마지막 건 제외 모든 레코드의 RecordItem.amount → 0
  const recordsToZero = sortedRecords.slice(0, -1)
  let accumulatedAmount = 0

  for (const record of recordsToZero) {
    const recordTotal = record.items.reduce((sum, item) => sum + item.amount, 0)
    accumulatedAmount += recordTotal

    await tx.recordItem.updateMany({
      where: { workRecordId: record.id },
      data: { amount: 0 },
    })

    // 마지막 건에 날짜 포함된 이월 수금 항목 추가
    if (recordTotal > 0) {
      await tx.recordItem.create({
        data: {
          workRecordId: lastRecord.id,
          name: `${CARRYOVER_ITEM_PREFIX}${format(toKSTLocal(record.date), "yyyy-MM-dd")})`,
          amount: recordTotal,
          quantity: 1,
          // 이월분은 새 매출이 아니라 이전 방문 매출의 이동이므로 매출 원금은 0
          salesAmount: 0,
        },
      })
    }
  }

  // 3. 전체 COLLECTED 처리
  const allRecordIds = sortedRecords.map((r) => r.id)
  await tx.workRecord.updateMany({
    where: { id: { in: allRecordIds } },
    data: {
      collectionStatus: "COLLECTED",
      collectedAt,
      collectedByUserId,
    },
  })

  return {
    updatedCount: allRecordIds.length,
    accumulatedAmount,
  }
}
