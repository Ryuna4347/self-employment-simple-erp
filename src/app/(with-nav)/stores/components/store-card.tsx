"use client"

import React, { useCallback, useState } from "react"
import { CalendarCheck, ChevronDown, Pencil, Trash2, Loader2 } from "lucide-react"
import { AddressButton } from "@/components/common/address-button"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Store } from "../hooks/use-stores"

interface StoreCardProps {
  store: Store
  /** 목록 표시 순서 (0부터) - 카드 좌상단 순번 표시용 */
  index: number
  onEdit?: (store: Store) => void
  /** 삭제 버튼 클릭 → 부모가 삭제 사유 모달을 연다 */
  onDelete?: (store: Store) => void
  /** 방문일 모달 열기 (카드가 접혀 있어도 보이는 버튼) */
  onShowVisitDates?: (store: Store) => void
  isDeleting?: boolean
}

const paymentTypeLabels: Record<string, string> = {
  CASH: "현금",
  ACCOUNT: "계좌",
  CARD: "카드",
}

const receiptTypeLabels: Record<string, string> = {
  NONE: "없음",
  SIMPLE_RECEIPT: "간이 영수증",
  TRANSACTION_STATEMENT: "거래명세서",
}

export const StoreCard = React.memo(function StoreCard({
  store,
  index,
  onEdit,
  onDelete,
  onShowVisitDates,
  isDeleting,
}: StoreCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const toggleExpand = useCallback(() => {
    setIsExpanded((v) => !v)
  }, [])

  const handleToggleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        toggleExpand()
      }
    },
    [toggleExpand],
  )

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation()
    onEdit?.(store)
  }

  const handleShowVisitDates = (e: React.MouseEvent) => {
    // 카드 펼침 토글로 전파되지 않도록 차단
    e.stopPropagation()
    onShowVisitDates?.(store)
  }

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDelete?.(store)
  }

  return (
    <div
      className={cn(
        "bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden transition-all",
        "hover:shadow-md"
      )}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={toggleExpand}
        onKeyDown={handleToggleKeyDown}
        className="w-full text-left focus:outline-none p-4 cursor-pointer"
      >
        {/*
          모바일: 매장명+화살표 / 주소 / 배지+방문일 3줄 (한 줄에 모으면 매장명·배지가 글자 단위로 꺾임)
          sm 이상: 매장명·배지·방문일·화살표 한 줄 + 주소
        */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_1.25rem] items-start gap-x-3 sm:grid-cols-[fit-content(60%)_minmax(0,1fr)_auto_auto] sm:gap-x-2">
          <div className="col-span-2 col-start-1 row-start-1 flex min-w-0 gap-2 sm:col-span-1 sm:self-center">
            <span className="font-semibold text-gray-400 text-base flex-shrink-0">
              {index + 1}.
            </span>
            <h3 className="min-w-0 font-semibold text-gray-900 text-base break-keep [overflow-wrap:anywhere]">
              {store.name}
            </h3>
          </div>

          {/* 주소: 탭 시 지도 연동/복사 선택 (동작은 AddressButton 참고) */}
          <div className="col-span-full row-start-2 mt-1 min-w-0">
            <AddressButton address={store.address} className="text-left" />
          </div>

          {/* 배지: 줄바꿈 없이 한 줄, 긴 입금자명은 말줄임 (전체는 펼침 영역에서 확인) */}
          <div className="col-start-1 row-start-3 mt-2 flex min-h-7 min-w-0 items-center gap-1.5 self-center sm:col-start-2 sm:row-start-1 sm:mt-0">
            {store.assignedUser && (
              <span className="max-w-1/2 flex-shrink-0 truncate px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                {store.assignedUser.name}
              </span>
            )}
            {store.PaymentType === "ACCOUNT" && store.managerName && (
              <span className="min-w-0 truncate px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium">
                {store.managerName}
              </span>
            )}
          </div>

          {onShowVisitDates && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="col-span-2 col-start-2 row-start-3 mt-2 h-7 px-2 text-xs has-[>svg]:px-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:mt-0"
              aria-label={`${store.name} 방문일 보기`}
              onClick={handleShowVisitDates}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <CalendarCheck className="size-3.5" />
              방문일
            </Button>
          )}

          <ChevronDown
            className={cn(
              "col-start-3 row-start-1 mt-0.5 size-5 text-gray-400 transition-transform duration-300 sm:col-start-4 sm:mt-1",
              isExpanded && "rotate-180"
            )}
          />
        </div>
      </div>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-gray-200 p-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-gray-600">결제방식</span>
                <p className="font-medium text-gray-900 mt-0.5">
                  {paymentTypeLabels[store.PaymentType]}
                </p>
              </div>
              {store.managerName && (
                <div>
                  <span className="text-gray-600">입금자</span>
                  <p className="font-medium text-gray-900 mt-0.5">
                    {store.managerName}
                  </p>
                </div>
              )}
              {store.assignedUser && (
                <div>
                  <span className="text-gray-600">담당직원</span>
                  <p className="font-medium text-gray-900 mt-0.5">
                    {store.assignedUser.name}
                  </p>
                </div>
              )}
              <div>
                <span className="text-gray-600">영수증 종류</span>
                <p className="font-medium text-gray-900 mt-0.5">
                  {receiptTypeLabels[store.receiptType] ?? "없음"}
                </p>
              </div>
            </div>

            {store.note && (
              <div className="text-sm">
                <span className="text-gray-600">특이사항</span>
                <p className="font-medium text-gray-900 mt-0.5">
                  {store.note}
                </p>
              </div>
            )}

            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-2">
                매장 기본 품목
              </h4>
              {store.storeItems.length > 0 ? (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-gray-700 font-medium">
                          품목명
                        </th>
                        <th className="px-3 py-2 text-right text-gray-700 font-medium">
                          기본 수량
                        </th>
                        <th className="px-3 py-2 text-right text-gray-700 font-medium">
                          금액
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {store.storeItems.map((item) => (
                        <tr key={item.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-900">
                            {item.name}
                          </td>
                          <td className="px-3 py-2 text-right text-gray-700">
                            {item.quantity}
                          </td>
                          <td className="px-3 py-2 text-right text-gray-700">
                            {item.amount.toLocaleString()}원
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-6 bg-gray-50 rounded-lg text-gray-400 text-sm">
                  등록된 기본 품목이 없습니다
                </div>
              )}
            </div>

            {(onEdit || onDelete) && (
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleEdit}
                  disabled={isDeleting}
                  className="flex-1"
                >
                  <Pencil className="size-4" />
                  수정
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="flex-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  {isDeleting ? "삭제 중..." : "삭제"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
})

StoreCard.displayName = "StoreCard"
