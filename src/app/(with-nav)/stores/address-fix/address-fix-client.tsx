"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { CircleCheck } from "lucide-react"
import { toast } from "sonner"
import { MountOnFirstOpen } from "@/components/common/mount-on-first-open"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api-client"
import { preloadOnIdle } from "@/lib/preload-on-idle"
import { ADDRESS_FIX_PAGE_SIZE, isExactAddress, isSidoOnly, splitAddress } from "@/lib/store-address"
import { cn } from "@/lib/utils"
import { AddressFixCard, addressFixCardId } from "./address-fix-card"
import {
  useAddressFixStores,
  useAddressSuggestions,
  useSaveAddresses,
  type AddressFixStore,
  type AddressSuggestion,
} from "./use-address-fix"

// 주소 검색은 눌렀을 때만 필요하므로 초기 번들에서 분리한다 (로더는 미리 받기와 공유)
const loadAddressSearchDialog = () => import("@/components/common/address-search-dialog")
const AddressSearchDialog = dynamic(() => loadAddressSearchDialog().then((m) => m.AddressSearchDialog), {
  ssr: false,
})

/** 매장별로 직원이 바꾼 값 (바꾸지 않은 값은 추천·현재 주소에서 가져온다) */
interface Draft {
  picked?: string
  found?: string
  detail?: string
}

/** 서버가 돌려준 매장별 오류 (`details[].field` = 매장 ID) */
function getStoreErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {}
  const details = (error.data as { error?: { details?: { field: string; message: string }[] } } | null)?.error?.details
  return Object.fromEntries((details ?? []).map(({ field, message }) => [field, message]))
}

export function AddressFixClient() {
  const { data: stores = [], isLoading, isError, refetch } = useAddressFixStores()
  const saveMutation = useSaveAddresses()

  /** 화면에 나온 묶음 수. 끝까지 스크롤하면 하나씩 늘고, 저장하면 처음으로 돌아간다 */
  const [visiblePages, setVisiblePages] = useState(1)
  /** 저장 오류를 고치는 동안에는 저장할 매장이 늘지 않도록 더 불러오지 않는다 */
  const [isLocked, setIsLocked] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [searchStore, setSearchStore] = useState<AddressFixStore | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  const getPageIds = (index: number) =>
    stores.slice(index * ADDRESS_FIX_PAGE_SIZE, (index + 1) * ADDRESS_FIX_PAGE_SIZE).map((store) => store.id)
  const visibleStores = stores.slice(0, visiblePages * ADDRESS_FIX_PAGE_SIZE)
  const pageCount = Math.ceil(visibleStores.length / ADDRESS_FIX_PAGE_SIZE)
  const hasMore = visibleStores.length < stores.length

  const suggestionQueries = useAddressSuggestions(
    Array.from({ length: pageCount }, (_, index) => getPageIds(index)),
    getPageIds(pageCount),
  )
  const suggestions = Object.assign({}, ...suggestionQueries.map((query) => query.data)) as Record<
    string,
    AddressSuggestion | null | undefined
  >
  const isSuggesting = suggestionQueries.some((query) => query.isLoading)
  const failedQueries = suggestionQueries.filter((query) => query.isError)

  // 목록 끝이 보이면 다음 묶음을 이어 붙인다 (지금 묶음의 추천을 다 찾은 뒤에)
  const loadMoreRef = useRef<HTMLDivElement>(null)
  const canLoadMore = hasMore && !isSuggesting && !isLocked && !saveMutation.isPending
  useEffect(() => {
    const element = loadMoreRef.current
    if (!element || !canLoadMore) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisiblePages((pages) => pages + 1)
      },
      { rootMargin: "200px" },
    )
    observer.observe(element)
    return () => observer.disconnect()
    // visiblePages: 이어 붙인 뒤에도 끝이 보이면 다시 확인한다
  }, [canLoadMore, visiblePages])

  useEffect(() => {
    if (isLoading) return
    return preloadOnIdle([loadAddressSearchDialog])
  }, [isLoading])

  /** 선택된 주소. 확실한 추천만 미리 선택하고, 나머지는 직접 골라야 한다 */
  const getPicked = (storeId: string): string => {
    const suggestion = suggestions[storeId]
    return drafts[storeId]?.picked ?? (suggestion?.confident ? suggestion.address : "")
  }
  const getDetail = (store: AddressFixStore): string =>
    drafts[store.id]?.detail ?? splitAddress(store.address).detail

  const updateDraft = useCallback((storeId: string, change: Draft) => {
    setDrafts((prev) => ({ ...prev, [storeId]: { ...prev[storeId], ...change } }))
    if (change.picked) {
      setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== storeId)))
    }
  }, [])
  const handlePick = useCallback((storeId: string, picked: string) => updateDraft(storeId, { picked }), [updateDraft])
  const handleDetailChange = useCallback(
    (storeId: string, detail: string) => updateDraft(storeId, { detail }),
    [updateDraft],
  )
  const handleSearch = useCallback((store: AddressFixStore) => {
    setSearchStore(store)
    setIsSearchOpen(true)
  }, [])

  /** 오류를 표시하고 화면에서 가장 위에 있는 오류 매장으로 스크롤 */
  const showErrors = (next: Record<string, string>) => {
    setErrors(next)
    const first = visibleStores.find((store) => next[store.id])
    if (first) setIsLocked(true)
    const card = first && document.getElementById(addressFixCardId(first.id))
    if (!card) return
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" })
  }

  const handleSave = () => {
    // 화면에 나온 모든 매장에 정확한 주소가 있어야 저장한다 (건너뛰기 없음)
    const missing = visibleStores.filter((store) => !isExactAddress(getPicked(store.id)))
    if (missing.length > 0) {
      showErrors(
        Object.fromEntries(
          missing.map((store) => [
            store.id,
            suggestions[store.id] || drafts[store.id]?.found
              ? "주소를 선택하지 않았어요. 추천 주소가 맞는지 확인해 주세요."
              : "정확한 주소가 없어요. 주소 검색으로 주소를 찾아 주세요.",
          ]),
        ),
      )
      return
    }

    let unsavedPages = visiblePages
    saveMutation.mutate(
      {
        items: visibleStores.map((store) => ({
          storeId: store.id,
          address: getPicked(store.id),
          detail: getDetail(store),
        })),
        onPageSaved: () => {
          unsavedPages -= 1
        },
      },
      {
        onSuccess: ({ savedCount }) => {
          setErrors({})
          setIsLocked(false)
          setVisiblePages(1)
          // 아래쪽 저장 막대를 가리지 않도록 위에 띄운다
          toast.success(`${savedCount}곳의 주소를 저장했어요`, { position: "top-center" })
          window.scrollTo({ top: 0 })
        },
        // 실패 토스트는 QueryClient 전역 처리. 저장된 묶음은 목록에서 빠지므로 묶음 수도 맞춘다
        onError: (error) => {
          setVisiblePages(Math.max(unsavedPages, 1))
          showErrors(getStoreErrors(error))
        },
      },
    )
  }

  if (isLoading) {
    return <p className="py-24 text-center text-sm text-gray-500">매장을 불러오는 중...</p>
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <p className="text-sm text-gray-700">매장 목록을 불러오지 못했습니다</p>
        <Button variant="outline" onClick={() => refetch()}>
          다시 시도
        </Button>
      </div>
    )
  }

  if (stores.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-32 text-center">
        <CircleCheck className="size-12 text-blue-600" strokeWidth={1.75} />
        <h1 className="text-xl font-bold text-gray-900">주소 정리가 끝났어요</h1>
        <p className="text-sm text-gray-600">담당 매장의 주소가 모두 시·구까지 입력되어 있어요.</p>
        <Button asChild variant="outline" className="mt-3 h-11 px-5">
          <Link href="/stores">매장 목록으로</Link>
        </Button>
      </div>
    )
  }

  const errorCount = visibleStores.filter((store) => errors[store.id]).length
  const pickedCount = visibleStores.filter((store) => getPicked(store.id)).length
  let status = `${visibleStores.length}곳 중 ${pickedCount}곳 선택됨`
  if (errorCount > 0) status = `확인이 필요한 매장 ${errorCount}곳`
  if (isSuggesting) status = "추천 주소 찾는 중"
  if (saveMutation.isPending) status = "저장하는 중"

  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 pb-24">
      <div className="mb-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-xl font-bold text-gray-900">매장 주소 정리</h1>
          <span className="flex-shrink-0 text-sm font-medium text-blue-700">남은 매장 {stores.length}곳</span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600 break-keep">
          주소에 시·구가 빠진 내 담당 매장이에요. 추천 주소가 맞는지 확인하고, 다르면 주소 검색으로 바꿔 주세요.
        </p>
      </div>

      {failedQueries.length > 0 && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white p-3">
          <p className="text-sm text-gray-700 break-keep">추천 주소를 불러오지 못했어요. 다시 시도하거나 직접 검색해 주세요.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => failedQueries.forEach((query) => query.refetch())}
            disabled={failedQueries.some((query) => query.isFetching)}
          >
            다시 시도
          </Button>
        </div>
      )}

      <div className="space-y-4">
        {visibleStores.map((store, index) => (
          <AddressFixCard
            key={store.id}
            store={store}
            no={index + 1}
            suggestion={suggestions[store.id]}
            isSuggesting={suggestionQueries[Math.floor(index / ADDRESS_FIX_PAGE_SIZE)]?.isLoading ?? false}
            foundAddress={drafts[store.id]?.found}
            picked={getPicked(store.id)}
            detail={getDetail(store)}
            error={errors[store.id]}
            disabled={saveMutation.isPending}
            onPick={handlePick}
            onDetailChange={handleDetailChange}
            onSearch={handleSearch}
          />
        ))}
      </div>

      <div ref={loadMoreRef} className="py-6 text-center text-sm text-gray-600 break-keep">
        {!hasMore
          ? "마지막 매장이에요."
          : isLocked
            ? "위 매장을 모두 저장하면 다음 매장이 이어서 나와요."
            : "다음 매장을 불러오는 중이에요."}
      </div>

      {/* 저장 막대: 하단 네비 바로 위에 고정 */}
      <div className="fixed inset-x-0 bottom-[calc(3.2rem+env(safe-area-inset-bottom,0px))] z-40 border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <p aria-live="polite" className={cn("text-sm font-medium", errorCount > 0 ? "text-red-700" : "text-gray-700")}>
            {status}
          </p>
          <Button className="h-11 px-8" onClick={handleSave} disabled={isSuggesting || saveMutation.isPending}>
            저장
          </Button>
        </div>
      </div>

      <MountOnFirstOpen open={isSearchOpen}>
        <AddressSearchDialog
          open={isSearchOpen}
          onOpenChange={setIsSearchOpen}
          initialQuery={
            searchStore && !isSidoOnly(searchStore.address)
              ? (splitAddress(searchStore.address).base ?? searchStore.address)
              : undefined
          }
          onSelect={(address) => {
            if (searchStore) updateDraft(searchStore.id, { found: address, picked: address })
          }}
        />
      </MountOnFirstOpen>
    </div>
  )
}
