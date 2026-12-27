"use client"

import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
  ResponsiveModalDescription,
  ResponsiveModalFooter,
} from "@/components/ui/responsive-modal"
import { Button } from "@/components/ui/button"
import { formatStoreDeletionReason } from "@/lib/store-deletion"
import type { DeletedStore } from "../hooks/use-deleted-stores"

interface RestoreStoreModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 복구 대상 (닫히는 동안에도 내용이 유지되도록 부모가 마지막 대상을 넘겨준다) */
  store: DeletedStore | null
  onConfirm: () => void
  isLoading: boolean
}

/**
 * 매장 복구 재확인 모달
 *
 * deleted-stores-content에서 next/dynamic + MountOnFirstOpen으로 지연 로드한다.
 * 내부 상태가 없어 open=true로 처음 마운트되어도 그대로 동작한다.
 */
export function RestoreStoreModal({
  open,
  onOpenChange,
  store,
  onConfirm,
  isLoading,
}: RestoreStoreModalProps) {
  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} mobileVariant="sheet">
      <ResponsiveModalContent className="sm:max-w-sm max-h-[90vh] overflow-hidden flex flex-col">
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>매장 복구</ResponsiveModalTitle>
          <ResponsiveModalDescription>
            <strong>{store?.name}</strong> 매장을 복구하시겠습니까?
          </ResponsiveModalDescription>
        </ResponsiveModalHeader>

        {store && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-0 space-y-3 text-sm">
            <p className="text-gray-500 break-keep">{store.address}</p>
            <p className="text-gray-700 break-keep">
              <span className="text-gray-500">삭제 사유</span>{" "}
              {formatStoreDeletionReason(store.reason, store.reasonDetail)}
            </p>

            <ul className="list-disc pl-5 space-y-1 text-gray-700">
              <li>매장 목록과 근무기록 매장 선택에 다시 표시됩니다</li>
              {store.templateCount > 0 && (
                <li>포함돼 있던 코스 {store.templateCount}개에 다시 표시됩니다</li>
              )}
              <li>대시보드의 제거된 매장에서 제외됩니다</li>
              <li>기본 품목과 담당자는 삭제 전 그대로 유지됩니다</li>
              {store.workRecordCount > 0 && (
                <li>
                  근무기록 {store.workRecordCount.toLocaleString()}건이 그대로
                  연결돼 있습니다
                </li>
              )}
            </ul>

            {store.pastDeletions.length > 0 && (
              <div className="rounded-md bg-gray-50 border border-gray-200 px-3 py-2">
                <p className="font-medium text-gray-700 mb-1">지난 삭제 이력</p>
                <ul className="space-y-0.5 text-gray-600">
                  {store.pastDeletions.map((log) => (
                    <li key={log.id} className="break-keep">
                      {log.deletedAt ?? "날짜 기록 없음"} 삭제
                      {log.restoredAt && ` → ${log.restoredAt} 복구`}
                      {" · "}
                      {formatStoreDeletionReason(log.reason, log.reasonDetail)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {store.hasActiveDuplicate && (
              <p
                role="alert"
                className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 break-keep"
              >
                같은 이름·주소의 매장이 이미 등록돼 있습니다. 복구하면 매장 목록에
                같은 매장이 두 개 표시됩니다.
              </p>
            )}
          </div>
        )}

        <ResponsiveModalFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            취소
          </Button>
          <Button onClick={onConfirm} disabled={isLoading || !store}>
            {isLoading ? "복구 중..." : "복구"}
          </Button>
        </ResponsiveModalFooter>
      </ResponsiveModalContent>
    </ResponsiveModal>
  )
}
