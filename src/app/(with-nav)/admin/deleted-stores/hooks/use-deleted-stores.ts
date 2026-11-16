import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { apiClient } from "@/lib/api-client"

// 삭제된 매장 (GET /api/admin/deleted-stores 응답 항목)
export interface DeletedStore {
  id: string
  name: string
  address: string
  managerName: string | null
  PaymentType: "CASH" | "ACCOUNT" | "CARD"
  /** 삭제일 (KST, YYYY-MM-DD). 삭제 시점 기록 도입 전에 삭제된 매장은 null */
  deletedAt: string | null
  assignedUser: { id: string; name: string } | null
  /** 연결된 근무기록 수 */
  workRecordCount: number
  /** 복구 시 다시 표시될 코스 수 */
  templateCount: number
  /** 같은 이름·주소의 활성 매장 존재 여부 (복구 시 중복) */
  hasActiveDuplicate: boolean
}

interface DeletedStoresResponse {
  data: DeletedStore[]
}

interface RestoreStoreResponse {
  data: { id: string; name: string; restoredTemplateCount: number }
  message?: string
}

// 쿼리 키 (["admin"] 하위라 매장 수정 등 기존 admin 무효화에도 함께 갱신됨)
const DELETED_STORES_KEY = ["admin", "deleted-stores"] as const

/**
 * 삭제된 매장 목록 조회 훅
 */
export function useDeletedStores() {
  return useQuery({
    queryKey: [...DELETED_STORES_KEY],
    queryFn: async () => {
      const response = await apiClient<DeletedStoresResponse>(
        "/api/admin/deleted-stores",
      )
      return response.data
    },
  })
}

/**
 * 삭제된 매장 복구 훅
 *
 * 실패 토스트는 QueryClient 전역 처리(MutationCache.onError)에 맡긴다.
 */
export function useRestoreStore() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient<RestoreStoreResponse>(
        `/api/admin/deleted-stores/${id}/restore`,
        { method: "POST" },
      )
      return response.data
    },
    onSuccess: (data) => {
      toast.success(`${data.name} 매장을 복구했습니다`)
    },
    // 이미 복구된 매장(404) 등 실패한 경우에도 목록을 최신 상태로 맞춘다
    onSettled: () => {
      // 삭제 매장 목록 + 대시보드 "제거된 매장"에서 제외
      queryClient.invalidateQueries({ queryKey: ["admin"] })
      // 매장 목록·코스(멤버)에 다시 표시
      queryClient.invalidateQueries({ queryKey: ["stores"] })
      queryClient.invalidateQueries({ queryKey: ["store-templates"] })
    },
  })
}
