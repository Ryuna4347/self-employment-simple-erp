"use client"

import { Loader2, MapPin, Package } from "lucide-react"
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalDescription,
  ResponsiveModalFooter,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from "@/components/ui/responsive-modal"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  useStoreTemplateItems,
  type StoreTemplate,
} from "../hooks/use-store-templates"

interface StoreTemplateItemsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 조회 대상 코스 (닫히는 동안 내용이 사라지지 않도록 닫힌 뒤에도 유지) */
  template: Pick<StoreTemplate, "id" | "name" | "memberCount"> | null
}

/**
 * 코스 챙길 물품 모달
 * - 코스 매장 방문 순서대로 매장별 기본 품목(품목명 × 수량) 표시
 * - 품목 없는 매장도 순서 유지를 위해 흐리게 표시
 * - 조회 전용 (체크·합계 없음)
 */
export function StoreTemplateItemsModal({
  open,
  onOpenChange,
  template,
}: StoreTemplateItemsModalProps) {
  const { data, error } = useStoreTemplateItems(template?.id ?? null, open)

  const stores = data?.stores ?? []
  const storeCount = data ? stores.length : template?.memberCount ?? 0
  const hasAnyItem = stores.some((store) => store.items.length > 0)

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} mobileVariant="fullscreen">
      <ResponsiveModalContent className="sm:max-w-lg flex flex-col sm:max-h-[80vh] overflow-hidden">
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>챙길 물품</ResponsiveModalTitle>
          <ResponsiveModalDescription className="break-all">
            {template?.name ?? "코스"} · 매장 {storeCount}곳 (방문 순서)
          </ResponsiveModalDescription>
        </ResponsiveModalHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-0">
          {error ? (
            <div className="py-10 text-center text-sm text-red-500">
              챙길 물품을 불러오지 못했습니다
            </div>
          ) : !data ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-gray-600">
              <Loader2 className="size-6 animate-spin text-gray-400" />
              물품 목록을 불러오는 중...
            </div>
          ) : !hasAnyItem ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <Package className="size-10 text-gray-300" strokeWidth={1.5} />
              <p className="text-sm font-semibold text-gray-700">챙길 물품이 없습니다</p>
              <p className="text-xs leading-relaxed text-gray-500">
                {stores.length === 0
                  ? "코스에 매장이 없어요."
                  : "코스 매장에 등록된 기본 품목이 없어요."}
                <br />
                매장 관리에서 매장별 기본 품목을 등록하면 여기에 표시됩니다.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-gray-100">
              {stores.map((store, index) => {
                const isEmpty = store.items.length === 0
                return (
                  <li
                    key={store.storeId}
                    className={cn("flex gap-3 py-3.5", isEmpty && "opacity-70")}
                  >
                    {/* 순서 번호 (표시 순서 기준 - 코스 카드와 동일) */}
                    <div className="size-8 flex-shrink-0 rounded-full bg-blue-100 text-blue-700 text-sm font-semibold flex items-center justify-center">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="pt-1">
                        <p className="text-[15px] font-semibold text-gray-900 break-all">
                          {store.name}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-gray-600">
                          <MapPin className="size-3 flex-shrink-0" />
                          <span className="line-clamp-1">{store.address}</span>
                        </p>
                      </div>
                      {isEmpty ? (
                        <p className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-[13px] text-gray-500">
                          등록된 기본 품목이 없습니다
                        </p>
                      ) : (
                        <ul className="divide-y divide-gray-200 rounded-lg bg-gray-50 px-3">
                          {store.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-3 py-2"
                            >
                              <span className="text-sm text-gray-800 break-all">{item.name}</span>
                              <span className="flex-shrink-0 text-[15px] font-bold tabular-nums text-gray-900">
                                <span className="mr-0.5 text-xs font-medium text-gray-500">×</span>
                                {item.quantity}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>

        <ResponsiveModalFooter className="pt-3 border-t border-gray-200">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            닫기
          </Button>
        </ResponsiveModalFooter>
      </ResponsiveModalContent>
    </ResponsiveModal>
  )
}
