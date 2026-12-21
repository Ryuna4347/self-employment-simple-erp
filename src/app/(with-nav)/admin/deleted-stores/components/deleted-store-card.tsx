"use client"

import { RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatStoreDeletionReason } from "@/lib/store-deletion"
import type { DeletedStore } from "../hooks/use-deleted-stores"

interface DeletedStoreCardProps {
  store: DeletedStore
  /** 복구 버튼 클릭 (쓰기 권한이 없으면 전달하지 않음 → 버튼 숨김) */
  onRestore?: (store: DeletedStore) => void
}

const paymentTypeLabels: Record<DeletedStore["PaymentType"], string> = {
  CASH: "현금",
  ACCOUNT: "계좌",
  CARD: "카드",
}

export function DeletedStoreCard({ store, onRestore }: DeletedStoreCardProps) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        {/* 좌측: 매장 정보 */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="font-semibold text-gray-900 text-base break-keep">
              {store.name}
            </h3>
            {store.assignedUser && (
              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                {store.assignedUser.name}
              </span>
            )}
            {store.deletionCount > 1 && (
              <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs font-medium">
                삭제 {store.deletionCount}회
              </span>
            )}
            {store.hasActiveDuplicate && (
              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-xs font-medium">
                같은 매장 등록됨
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 break-keep">{store.address}</p>
          <p className="text-sm text-gray-700 mt-1 break-keep">
            <span className="text-gray-500">사유</span>{" "}
            {formatStoreDeletionReason(store.reason, store.reasonDetail)}
          </p>
          {/* 항목 단위로만 줄바꿈되도록 (좁은 화면에서 "근무기록 1 / 건"처럼 끊기지 않게) */}
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500 mt-2 [&>li]:whitespace-nowrap">
            <li>삭제일 {store.deletedAt ?? "기록 없음"}</li>
            {store.deletedByName && <li>{store.deletedByName} 삭제</li>}
            <li>{paymentTypeLabels[store.PaymentType]}</li>
            <li>근무기록 {store.workRecordCount.toLocaleString()}건</li>
            {store.templateCount > 0 && <li>코스 {store.templateCount}개</li>}
          </ul>
        </div>

        {/* 우측: 복구 버튼 */}
        {onRestore && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onRestore(store)}
            className="shrink-0"
            aria-label={`${store.name} 복구`}
          >
            <RotateCcw className="size-4" />
            복구
          </Button>
        )}
      </div>
    </div>
  )
}
