import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { apiClient } from "@/lib/api-client"
import type { StoreDeletionReason } from "@/lib/store-deletion"

/** 지난 삭제 이력 1건 (복구된 삭제) */
export interface PastStoreDeletion {
  id: string
  /** null = 사유 기록 없음 */
  reason: StoreDeletionReason | null
  reasonDetail: string | null
  /** KST YYYY-MM-DD (기록 없으면 null) */
  deletedAt: string | null
  restoredAt: string | null
}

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
  /** 현재 삭제 사유 (null = 사유 기록 없음, 기능 도입 전 삭제) */
  reason: StoreDeletionReason | null
  /** 기타 사유 직접 입력 */
  reasonDetail: string | null
  /** 삭제한 직원 이름 (기록 없으면 null) */
  deletedByName: string | null
  /** 삭제된 횟수 (삭제 → 복구 → 재삭제면 2) */
  deletionCount: number
  /** 지난 삭제·복구 이력 (현재 삭제분 제외, 최신순) */
  pastDeletions: PastStoreDeletion[]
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
      // 매장 목록·코스(멤버)에 다시 표시 (분석 "매장 삭제 추이"의 복구 건수는 ["admin"] 무효화로 갱신)
      queryClient.invalidateQueries({ queryKey: ["stores"] })
      queryClient.invalidateQueries({ queryKey: ["store-templates"] })
    },
  })
}
