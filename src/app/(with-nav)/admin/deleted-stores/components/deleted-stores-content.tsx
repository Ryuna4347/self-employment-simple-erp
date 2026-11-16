"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { ArchiveRestore, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { EmptyState } from "@/components/common/empty-state"
import { RefreshFab } from "@/components/common/refresh-fab"
import { MountOnFirstOpen } from "@/components/common/mount-on-first-open"
import { useUser } from "@/components/providers/app-providers"
import { canWrite } from "@/lib/role-utils"
import { preloadOnIdle } from "@/lib/preload-on-idle"
import { DeletedStoreCard } from "./deleted-store-card"
import {
  useDeletedStores,
  useRestoreStore,
  type DeletedStore,
} from "../hooks/use-deleted-stores"

// 복구 확인 모달은 열 때만 필요하므로 초기 번들에서 분리한다
// (로더는 next/dynamic과 미리 받기에서 함께 써야 같은 청크를 재사용한다)
const loadRestoreStoreModal = () => import("./restore-store-modal")
const RestoreStoreModal = dynamic(
  () => loadRestoreStoreModal().then((m) => m.RestoreStoreModal),
  { ssr: false },
)

/**
 * 삭제 매장 관리 (목록 + 복구)
 *
 * 삭제된 매장을 모아 보고, 복구 버튼 → 재확인 모달 → 복구한다.
 * VIEWER는 목록만 볼 수 있고 복구 버튼은 렌더링하지 않는다.
 */
export function DeletedStoresContent() {
  const { role } = useUser()
  const writable = canWrite(role)

  const [search, setSearch] = useState("")
  // 모달이 닫히는 동안에도 내용이 유지되도록 대상과 열림 상태를 따로 둔다
  const [restoreTarget, setRestoreTarget] = useState<DeletedStore | null>(null)
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false)

  const {
    data: stores = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useDeletedStores()
  const restoreMutation = useRestoreStore()

  // 매장명/주소 검색 (목록 전체를 한 번에 받으므로 클라이언트에서 필터)
  const filteredStores = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return stores
    return stores.filter(
      (store) =>
        store.name.toLowerCase().includes(keyword) ||
        store.address.toLowerCase().includes(keyword),
    )
  }, [stores, search])

  // 목록을 그린 뒤 유휴 시간에 모달 청크를 미리 받아 첫 오픈 지연을 없앤다
  const shouldPreloadModal = writable && stores.length > 0
  useEffect(() => {
    if (!shouldPreloadModal) return
    return preloadOnIdle([loadRestoreStoreModal])
  }, [shouldPreloadModal])

  const handleRestoreClick = (store: DeletedStore) => {
    setRestoreTarget(store)
    setIsRestoreModalOpen(true)
  }

  const handleRestoreConfirm = () => {
    if (!restoreTarget) return
    restoreMutation.mutate(restoreTarget.id, {
      // 성공·실패 모두 닫는다 (실패 사유는 전역 토스트로 표시, 목록은 훅에서 다시 조회)
      onSettled: () => setIsRestoreModalOpen(false),
    })
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 pb-24">
      {/* 헤더 */}
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900 mb-2">삭제 매장</h1>
        <p className="text-gray-600 text-sm">
          삭제된 매장을 확인하고 복구합니다
        </p>
      </div>

      {/* 검색 */}
      <div className="relative mb-4">
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="매장명, 주소 검색"
          aria-label="삭제 매장 검색"
          className="pl-9 bg-white"
        />
      </div>

      {!isLoading && !isError && stores.length > 0 && (
        <p className="text-sm text-gray-500 mb-3">
          {search.trim()
            ? `${filteredStores.length}곳 / 전체 ${stores.length}곳`
            : `총 ${stores.length}곳`}
        </p>
      )}

      {/* 삭제 매장 목록 */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-12 text-gray-400">로딩 중...</div>
        ) : isError ? (
          <div className="text-center py-12 text-gray-400">
            삭제된 매장 목록을 불러오지 못했습니다
          </div>
        ) : stores.length === 0 ? (
          <EmptyState
            icon={ArchiveRestore}
            title="삭제된 매장이 없습니다"
            description="매장을 삭제하면 여기에서 복구할 수 있습니다"
          />
        ) : filteredStores.length === 0 ? (
          <EmptyState icon={Search} title="검색 결과가 없습니다" />
        ) : (
          filteredStores.map((store) => (
            <DeletedStoreCard
              key={store.id}
              store={store}
              onRestore={writable ? handleRestoreClick : undefined}
            />
          ))
        )}
      </div>

      {/* 복구 확인 모달 (처음 열 때 마운트) */}
      {writable && (
        <MountOnFirstOpen open={isRestoreModalOpen}>
          <RestoreStoreModal
            open={isRestoreModalOpen}
            onOpenChange={setIsRestoreModalOpen}
            store={restoreTarget}
            onConfirm={handleRestoreConfirm}
            isLoading={restoreMutation.isPending}
          />
        </MountOnFirstOpen>
      )}

      {/* 새로고침 버튼 */}
      <RefreshFab onRefresh={() => refetch()} isFetching={isFetching} />
    </div>
  )
}
