import { NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireWriteAccess, isErrorResponse } from "@/lib/auth-guard"
import { apiError, apiSuccess, ApiErrors, ErrorCode } from "@/lib/api-response"
import { suggestAddress, type AddressSuggestion } from "@/lib/address-suggestion"
import { getKakaoRestApiKey } from "@/lib/kakao-local"
import { ADDRESS_FIX_PAGE_SIZE } from "@/lib/store-address"
import { addressFixScope } from "../scope"

// 매장 20곳을 5곳씩 검색 (보통 3초 안팎, 카카오 응답이 늦을 때 대비)
export const maxDuration = 60
const CONCURRENCY = 5

const bodySchema = z.object({
  storeIds: z.array(z.string().min(1)).min(1).max(ADDRESS_FIX_PAGE_SIZE),
})

/**
 * POST /api/stores/address-fix/suggestions — 매장별 추천 주소 1개 (카카오 실시간 검색, 저장하지 않음)
 *
 * body: `{ storeIds }` → `{ suggestions: { [storeId]: { address, confident } | null } }`
 * 매장명·주소는 서버에서 읽어 카카오에 보낸다. 일부만 실패하면 그 매장은 null(추천 없음)로 준다.
 */
export async function POST(request: NextRequest) {
  const authResult = await requireWriteAccess()
  if (isErrorResponse(authResult)) return authResult

  const apiKey = getKakaoRestApiKey()
  if (!apiKey) {
    return apiError(ErrorCode.FEATURE_DISABLED, "주소 추천이 설정되지 않았습니다", 503)
  }

  const body: unknown = await request.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return ApiErrors.validationError("매장 목록이 올바르지 않습니다")
  }

  try {
    const stores = await prisma.store.findMany({
      where: { AND: [addressFixScope(authResult.user), { id: { in: parsed.data.storeIds } }] },
      select: { id: true, name: true, address: true },
    })

    const suggestions: Record<string, AddressSuggestion | null> = {}
    const failures: unknown[] = []
    const queue = [...stores]
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let store = queue.shift(); store; store = queue.shift()) {
          try {
            suggestions[store.id] = await suggestAddress(store, apiKey)
          } catch (error) {
            suggestions[store.id] = null
            failures.push(error)
          }
        }
      }),
    )

    if (failures.length > 0) {
      console.error(`[/api/stores/address-fix/suggestions] Kakao error (${failures.length}/${stores.length}):`, failures[0])
      if (failures.length === stores.length) {
        return apiError(ErrorCode.EXTERNAL_SERVICE_ERROR, "추천 주소를 찾지 못했습니다. 잠시 후 다시 시도해주세요", 502)
      }
    }

    return apiSuccess({ suggestions })
  } catch (error) {
    console.error("[/api/stores/address-fix/suggestions] POST error:", error)
    return ApiErrors.internalError("추천 주소를 불러오지 못했습니다")
  }
}
