"use client"

import { useState, useMemo, useCallback, useEffect, useRef } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { MapPin, Plus, Search, Store as StoreIcon } from "lucide-react"
import { useUser } from "@/components/providers/app-providers"
import { canWrite } from "@/lib/role-utils"
import { preloadOnIdle } from "@/lib/preload-on-idle"
import { RefreshFab } from "@/components/common/refresh-fab"
import { MountOnFirstOpen } from "@/components/common/mount-on-first-open"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { StoreCard } from "./store-card"
import {
  useStoresInfinite,
  useCreateStore,
  useUpdateStore,
  useDeleteStore,
  type Store,
  type StoreInput,
} from "../hooks/use-stores"
import type { StoreDeletionInput } from "@/lib/store-deletion"

// 매장 추가/수정 모달은 열 때만 필요하므로 초기 번들에서 분리한다
// (로더는 next/dynamic과 미리 받기에서 함께 써야 같은 청크를 재사용한다)
const loadStoreModal = () => import("./store-modal")
const StoreModal = dynamic(
  () => loadStoreModal().then((m) => m.StoreModal),
  { ssr: false }
)

// 방문일 모달도 열 때만 필요하므로 분리 (로더는 미리 받기와 공유)
const loadVisitDatesModal = () => import("./store-visit-dates-modal")
const StoreVisitDatesModal = dynamic(
  () => loadVisitDatesModal().then((m) => m.StoreVisitDatesModal),
  { ssr: false }
)

// 삭제 사유 모달도 삭제할 때만 필요하므로 분리 (로더는 미리 받기와 공유)
const loadDeleteModal = () => import("./store-delete-modal")
const StoreDeleteModal = dynamic(
  () => loadDeleteModal().then((m) => m.StoreDeleteModal),
  { ssr: false }
)

/**
 * 매장 관리 클라이언트 컴포넌트
 */
interface StoresClientProps {
  /** 매장 검색(상호 검색) 사용 가능 여부 (서버 환경변수 기준) */
  placeSearchEnabled?: boolean
}

export function StoresClient({ placeSearchEnabled = false }: StoresClientProps) {
  const { role } = useUser()
  const writable = canWrite(role)
  const [storeName, setStoreName] = useState("")
  const [searchStoreName, setSearchStoreName] = useState("")
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingStore, setEditingStore] = useState<Store | null>(null)
  // 방문일 모달 (닫는 애니메이션 동안 내용이 유지되도록 매장은 닫을 때 비우지 않음)
  const [isVisitDatesOpen, setIsVisitDatesOpen] = useState(false)
  const [visitDatesStore, setVisitDatesStore] = useState<Store | null>(null)
  // 삭제 사유 모달 (대상은 닫을 때 비우지 않음. 열 때마다 key를 바꿔 빈 폼으로 새로 마운트)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Store | null>(null)
  const [deleteModalKey, setDeleteModalKey] = useState(0)

  // react-query 훅
  const {
    data,
    isLoading,
    refetch,
    isFetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useStoresInfinite(searchStoreName || undefined)
  const createMutation = useCreateStore()
  const updateMutation = useUpdateStore()
  const deleteMutation = useDeleteStore()

  // 페이지 플래튼
  const stores = useMemo(
    () => data?.pages.flatMap((page) => page.stores) ?? [],
    [data]
  )

  // 목록을 그린 뒤 유휴 시간에 모달 청크를 미리 받아 첫 오픈 지연을 없앤다
  // (방문일 모달은 읽기 전용이라 권한과 무관하게, 매장 모달은 쓰기 권한이 있을 때만)
  useEffect(() => {
    if (isLoading) return
    return preloadOnIdle(
      writable
        ? [loadStoreModal, loadVisitDatesModal, loadDeleteModal]
        : [loadVisitDatesModal]
    )
  }, [isLoading, writable])

  // 무한 스크롤 트리거
  const loadMoreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = loadMoreRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage()
        }
      },
      { threshold: 0 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  // 검색 실행
  const handleSearch = useCallback(() => {
    setSearchStoreName(storeName.trim())
  }, [storeName])

  // 매장 추가 버튼 핸들러
  const handleAddStore = () => {
    setEditingStore(null)
    setIsModalOpen(true)
  }

  // 매장 수정 버튼 핸들러
  const handleEditStore = (store: Store) => {
    setEditingStore(store)
    setIsModalOpen(true)
  }

  // 방문일 모달 열기 (StoreCard memo 유지를 위해 참조 고정)
  const handleShowVisitDates = useCallback((store: Store) => {
    setVisitDatesStore(store)
    setIsVisitDatesOpen(true)
  }, [])

  // 매장 삭제 버튼 → 삭제 사유 모달 열기
  const handleDeleteStore = (store: Store) => {
    setDeleteTarget(store)
    setDeleteModalKey((key) => key + 1)
    setIsDeleteOpen(true)
  }

  // 삭제 사유 선택 후 삭제 실행 (실패 토스트는 QueryClient 전역 처리)
  const handleConfirmDelete = (input: StoreDeletionInput) => {
    if (!deleteTarget) return
    deleteMutation.mutate(
      { id: deleteTarget.id, ...input },
      { onSuccess: () => setIsDeleteOpen(false) }
    )
  }

  // 모달 제출 핸들러
  const handleModalSubmit = (data: StoreInput) => {
    if (editingStore) {
      updateMutation.mutate(
        { id: editingStore.id, ...data },
        {
          onSuccess: () => {
            setIsModalOpen(false)
            setEditingStore(null)
          },
        }
      )
    } else {
      createMutation.mutate(data, {
        onSuccess: () => {
          setIsModalOpen(false)
        },
      })
    }
  }

  // 삭제 진행 중인 매장 ID
  const deletingId = deleteMutation.isPending ? deleteMutation.variables?.id : null

  const isSubmitting = createMutation.isPending || updateMutation.isPending

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 pb-24">
      {/* 헤더 */}
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">매장 관리</h1>
          <p className="text-gray-600 text-sm break-keep">
            매장 정보와 기본 품목을 관리합니다
          </p>
        </div>
        {/* 임시: 매장 주소 정리(일회용 화면)로 이동. 정리가 끝나면 화면과 함께 지운다 */}
        {writable && (
          <Button asChild variant="outline" className="flex-shrink-0">
            <Link href="/stores/address-fix">
              <MapPin className="size-4" />
              주소 정리
            </Link>
          </Button>
        )}
      </div>

      {/* 검색 */}
      <div className="flex gap-1.5 mb-4">
        <Input
          className="h-8 text-sm"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch()
          }}
          placeholder="매장명, 주소, 담당자 검색..."
        />
        <Button variant="outline" size="sm" onClick={handleSearch}>
          <Search className="size-4" />
        </Button>
      </div>

      {/* 매장 목록 */}
      <div className="space-y-3">
        {isLoading ? (
          // 로딩 상태
          <div className="text-center py-12 text-gray-400">로딩 중...</div>
        ) : stores.length === 0 ? (
          // 빈 상태
          <div className="text-center py-12">
            <StoreIcon className="size-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-400">
              {searchStoreName ? "검색 결과가 없습니다" : "등록된 매장이 없습니다"}
            </p>
            {!searchStoreName && (
              <p className="text-gray-400 text-sm mt-1">
                우측 하단 버튼을 눌러 매장을 추가하세요
              </p>
            )}
          </div>
        ) : (
          // 매장 리스트
          stores.map((store, index) => (
            <StoreCard
              key={store.id}
              store={store}
              index={index}
              onEdit={writable ? handleEditStore : undefined}
              onDelete={writable ? handleDeleteStore : undefined}
              onShowVisitDates={handleShowVisitDates}
              isDeleting={deletingId === store.id}
            />
          ))
        )}
      </div>

      {/* 무한 스크롤 트리거 */}
      <div ref={loadMoreRef} className="h-1" />
      {isFetchingNextPage && (
        <div className="text-center py-4 text-gray-500 text-sm">불러오는 중...</div>
      )}

      {/* 새로고침 버튼 */}
      <RefreshFab
        onRefresh={() => refetch()}
        isFetching={isFetching}
        offset="stacked"
      />

      {/* FAB (Floating Action Button) */}
      {writable && (
        <button
          onClick={handleAddStore}
          className="fixed bottom-[5.75rem] right-6 size-14 rounded-full shadow-lg transition-all z-40 flex items-center justify-center bg-primary hover:bg-primary/90 text-primary-foreground focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
          aria-label="매장 추가"
        >
          <Plus className="size-6" />
        </button>
      )}

      {/* 매장 추가/수정 모달 (처음 열 때 마운트) */}
      {writable && (
        <MountOnFirstOpen open={isModalOpen}>
          <StoreModal
            open={isModalOpen}
            onOpenChange={(open) => {
              setIsModalOpen(open)
              if (!open) setEditingStore(null)
            }}
            onSubmit={handleModalSubmit}
            editStore={editingStore}
            isLoading={isSubmitting}
            placeSearchEnabled={placeSearchEnabled}
          />
        </MountOnFirstOpen>
      )}

      {/* 매장 삭제 사유 모달 (처음 열 때 마운트, 목록 전체에서 1개만 사용) */}
      {writable && (
        <MountOnFirstOpen open={isDeleteOpen}>
          <StoreDeleteModal
            key={deleteModalKey}
            open={isDeleteOpen}
            onOpenChange={setIsDeleteOpen}
            store={deleteTarget}
            onConfirm={handleConfirmDelete}
            isLoading={deleteMutation.isPending}
          />
        </MountOnFirstOpen>
      )}

      {/* 매장 방문일 모달 (처음 열 때 마운트, 목록 전체에서 1개만 사용) */}
      <MountOnFirstOpen open={isVisitDatesOpen}>
        <StoreVisitDatesModal
          open={isVisitDatesOpen}
          onOpenChange={setIsVisitDatesOpen}
          store={visitDatesStore}
        />
      </MountOnFirstOpen>
    </div>
  )
}
