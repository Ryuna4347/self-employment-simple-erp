import { queryOptions, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import type { AddressSuggestion } from "@/lib/address-suggestion"
import { ADDRESS_FIX_PAGE_SIZE } from "@/lib/store-address"

export type { AddressSuggestion }

/** GET /api/stores/address-fix 응답 항목 */
export interface AddressFixStore {
  id: string
  name: string
  address: string
  /** false면 담당자가 없는 매장 (관리자에게만 보임) */
  isMine: boolean
}

export interface AddressFixItem {
  storeId: string
  /** 건물번호까지의 주소 */
  address: string
  /** 층·호수 */
  detail: string
}

const API_URL = "/api/stores/address-fix"
const STORES_KEY = ["address-fix", "stores"] as const

export function useAddressFixStores() {
  return useQuery({
    queryKey: STORES_KEY,
    queryFn: async () => {
      const response = await apiClient<{ data: { stores: AddressFixStore[] } }>(API_URL)
      return response.data.stores
    },
    // 작업 도중 목록이 바뀌어 묶음이 밀리지 않도록 다시 받지 않는다 (저장한 매장은 캐시에서 뺀다)
    staleTime: Infinity,
  })
}

/** 매장 한 묶음의 추천 주소 (카카오 실시간 검색). 같은 묶음은 화면을 떠날 때까지 다시 찾지 않는다 */
function suggestionsQueryOptions(storeIds: string[]) {
  return queryOptions({
    queryKey: ["address-fix", "suggestions", storeIds],
    queryFn: async () => {
      const response = await apiClient<{ data: { suggestions: Record<string, AddressSuggestion | null> } }>(
        `${API_URL}/suggestions`,
        { method: "POST", json: { storeIds } },
      )
      return response.data.suggestions
    },
    staleTime: Infinity,
    retry: 1,
  })
}

/**
 * 화면에 나온 묶음들의 추천 주소. 모두 찾으면 다음 묶음(nextPage)을 미리 찾아 둔다
 * @param pages 묶음별 매장 ID
 */
export function useAddressSuggestions(pages: string[][], nextPage: string[]) {
  const queries = useQueries({
    queries: pages.map((storeIds) => suggestionsQueryOptions(storeIds)),
  })
  useQuery({
    ...suggestionsQueryOptions(nextPage),
    enabled: nextPage.length > 0 && queries.every((query) => query.isSuccess),
  })
  return queries
}

interface SaveInput {
  items: AddressFixItem[]
  /** 한 묶음이 저장될 때마다 호출 */
  onPageSaved: (storeIds: Set<string>) => void
}

/** 화면에 나온 매장을 20곳씩 나눠 차례로 저장한다. 도중에 실패하면 그때까지 저장된 매장만 목록에서 뺀다 */
export function useSaveAddresses() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ items, onPageSaved }: SaveInput) => {
      const savedIds = new Set<string>()
      try {
        for (let i = 0; i < items.length; i += ADDRESS_FIX_PAGE_SIZE) {
          const pageItems = items.slice(i, i + ADDRESS_FIX_PAGE_SIZE)
          await apiClient<{ data: { savedCount: number } }>(API_URL, {
            method: "PATCH",
            json: { items: pageItems },
          })
          pageItems.forEach((item) => savedIds.add(item.storeId))
          onPageSaved(new Set(pageItems.map((item) => item.storeId)))
        }
      } finally {
        if (savedIds.size > 0) {
          queryClient.setQueryData<AddressFixStore[]>(STORES_KEY, (stores) =>
            stores?.filter((store) => !savedIds.has(store.id)),
          )
          // 매장 주소와 근무기록 주소 스냅샷이 함께 바뀐다
          queryClient.invalidateQueries({ queryKey: ["stores"] })
          queryClient.invalidateQueries({ queryKey: ["work-records"] })
          queryClient.invalidateQueries({ queryKey: ["admin"] })
        }
      }
      return { savedCount: savedIds.size }
    },
  })
}
