import { NextRequest } from "next/server"
import { z } from "zod"
import { format } from "date-fns"
import { prisma } from "@/lib/prisma"
import { requireAdminRead, requireWriteAccess, isErrorResponse } from "@/lib/auth-guard"
import { apiSuccess, ApiErrors } from "@/lib/api-response"
import { toKSTLocal } from "@/lib/date-utils"

// 수금 확인 요청 생성 스키마
// storeId / storeNameSnapshot 은 하위 호환을 위해 받기만 하고, 실제 값은 서버가 근무기록에서 도출한다.
// (클라이언트 값을 그대로 쓰면 storeId 생략 시 다른 매장 기록을 섞거나 매장명을 위조할 수 있음)
const createSchema = z.object({
  storeId: z.string().nullish(),
  storeNameSnapshot: z.string().optional(),
  workRecordIds: z.array(z.string()).min(1, "최소 1개 이상의 기록을 선택해주세요"),
  note: z.string().optional(),
})

// 수금 확인 요청 생성
export async function POST(request: NextRequest) {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  const { user } = authResult

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return ApiErrors.validationError("유효한 JSON 형식이 아닙니다")
  }

  const parseResult = createSchema.safeParse(body)
  if (!parseResult.success) {
    const firstError = parseResult.error.issues[0]
    return ApiErrors.validationError(firstError.message)
  }

  const { storeId: requestedStoreId, workRecordIds, note } = parseResult.data

  // 모든 workRecordId가 요청자 소유 + UNCOLLECTED + 같은 매장인지 검증
  const records = await prisma.workRecord.findMany({
    where: { id: { in: workRecordIds } },
    select: {
      id: true,
      userId: true,
      collectionStatus: true,
      storeId: true,
      storeNameSnapshot: true,
      store: { select: { name: true } },
    },
  })

  if (records.length !== workRecordIds.length) {
    return ApiErrors.validationError("일부 근무기록을 찾을 수 없습니다")
  }

  for (const record of records) {
    if (record.userId !== user.id) {
      return ApiErrors.forbidden("본인의 근무기록만 요청할 수 있습니다")
    }
    if (record.collectionStatus !== "UNCOLLECTED") {
      return ApiErrors.validationError("미수 상태인 기록만 요청할 수 있습니다")
    }
  }

  // 매장 판별은 클라이언트 값이 아니라 기록 기준으로 한다.
  // - 매장이 연결된 기록: 모두 같은 storeId 여야 함
  // - 매장 연결이 없는 기록(직접 입력/매장 삭제로 해제): 모두 storeId 가 없고 매장명 스냅샷이 같아야 함
  const firstRecord = records[0]
  const storeId = firstRecord.storeId
  // (기록 1건이면 비교 대상이 없으므로 매장명 스냅샷이 없는 레거시 기록도 허용)
  const isSameStore = records.length === 1 || records.every((record) =>
    storeId
      ? record.storeId === storeId
      : record.storeId === null &&
        !!firstRecord.storeNameSnapshot &&
        record.storeNameSnapshot === firstRecord.storeNameSnapshot
  )
  if (!isSameStore) {
    return ApiErrors.validationError("같은 매장의 기록만 요청할 수 있습니다")
  }
  // 하위 호환: 클라이언트가 storeId 를 보냈다면 기록의 매장과 일치해야 함
  if (requestedStoreId && requestedStoreId !== storeId) {
    return ApiErrors.validationError("같은 매장의 기록만 요청할 수 있습니다")
  }

  // 요청 카드에 표시할 매장명 — 기록 화면과 같은 우선순위(스냅샷 → 현재 매장명)
  const storeNameSnapshot =
    firstRecord.storeNameSnapshot ?? firstRecord.store?.name ?? "알 수 없음"

  // 이미 대기 중인 다른 요청에 포함된 기록은 중복 요청 불가 (승인 시 이월 수금이 두 번 처리되는 것 방지)
  const pendingItem = await prisma.collectionRequestItem.findFirst({
    where: {
      workRecordId: { in: workRecordIds },
      collectionRequest: { status: "PENDING" },
    },
    select: { id: true },
  })
  if (pendingItem) {
    return ApiErrors.alreadyExists("이미 수금 확인 요청 중인 기록이 포함되어 있습니다")
  }

  // 같은 매장에 PENDING 요청이 이미 있는지 확인
  if (storeId) {
    const existingRequest = await prisma.collectionRequest.findFirst({
      where: { storeId, status: "PENDING" },
      select: { id: true },
    })
    if (existingRequest) {
      return ApiErrors.alreadyExists("해당 매장에 이미 대기 중인 수금 확인 요청이 있습니다")
    }
  }

  // 트랜잭션으로 CollectionRequest + Items 생성
  const collectionRequest = await prisma.$transaction(async (tx) => {
    return tx.collectionRequest.create({
      data: {
        storeId,
        storeNameSnapshot,
        requesterId: user.id,
        note: note || null,
        items: {
          create: workRecordIds.map((workRecordId) => ({ workRecordId })),
        },
      },
      include: {
        items: { select: { workRecordId: true } },
      },
    })
  })

  return apiSuccess(collectionRequest, 201)
}

// 수금 확인 요청 목록 조회 (관리자 + 열람자)
export async function GET(request: NextRequest) {
  const authResult = await requireAdminRead()
  if (isErrorResponse(authResult)) return authResult

  const searchParams = request.nextUrl.searchParams
  const status = searchParams.get("status") || "PENDING"
  const page = Math.max(1, Number(searchParams.get("page") || "1"))
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "20")))

  const where = {
    status: status as "PENDING" | "APPROVED" | "REJECTED",
  }

  const [requests, totalCount] = await Promise.all([
    prisma.collectionRequest.findMany({
      where,
      include: {
        requester: { select: { id: true, name: true } },
        reviewer: { select: { id: true, name: true } },
        items: {
          include: {
            workRecord: {
              select: {
                id: true,
                date: true,
                storeNameSnapshot: true,
                items: { select: { id: true, name: true, amount: true, quantity: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.collectionRequest.count({ where }),
  ])

  // 각 요청의 총액 계산 + KST 포맷 + items 명시 매핑
  const data = requests.map((req) => {
    // RecordItem 합계는 프로젝트 컨벤션에 따라 amount 단독 합산
    // (collection-history, [id]/route.ts, work-records 등 모든 라우트 일관)
    const items = req.items
      .map((item) => {
        const itemsTotal = item.workRecord.items.reduce((sum, ri) => sum + ri.amount, 0)
        return {
          id: item.id,
          workRecordId: item.workRecordId,
          workRecord: {
            id: item.workRecord.id,
            date: format(toKSTLocal(item.workRecord.date), "yyyy-MM-dd"),
            storeNameSnapshot: item.workRecord.storeNameSnapshot,
            items: item.workRecord.items,
            itemsTotal,
          },
        }
      })
      // workRecord.date 오름차순 정렬 (이력 카드와 동일)
      .sort((a, b) => a.workRecord.date.localeCompare(b.workRecord.date))

    const totalAmount = items.reduce((sum, it) => sum + it.workRecord.itemsTotal, 0)

    return {
      ...req,
      createdAt: format(toKSTLocal(req.createdAt), "yyyy-MM-dd HH:mm"),
      reviewedAt: req.reviewedAt
        ? format(toKSTLocal(req.reviewedAt), "yyyy-MM-dd HH:mm")
        : null,
      items,
      totalAmount,
      recordCount: req.items.length,
    }
  })

  const totalPages = Math.ceil(totalCount / limit)

  return apiSuccess({
    requests: data,
    pagination: {
      page,
      limit,
      totalCount,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  })
}
