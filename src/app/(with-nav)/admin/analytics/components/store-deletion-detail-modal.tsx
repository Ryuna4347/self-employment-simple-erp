"use client"

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
  ResponsiveModalDescription,
} from "@/components/ui/responsive-modal"
import { STORE_DELETION_REASON_LABELS, formatStoreDeletionReason } from "@/lib/store-deletion"
import type { StoreDeletionAnalytics } from "@/types/analytics"
import { SegmentedControl } from "./segmented-control"
import {
  REASON_COLORS,
  STORE_DELETION_MODES,
  countsFor,
  deltaArrow,
  formatDelta,
  sumCounts,
  visibleReasonKeys,
  type StoreDeletionMode,
} from "./store-deletion-shared"

interface StoreDeletionDetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 섹션이 이미 받은 조회 결과 (모달은 따로 조회하지 않음) */
  data: StoreDeletionAnalytics
  /** 복구 포함/제외 (섹션 차트와 같은 값을 공유) */
  mode: StoreDeletionMode
  onModeChange: (mode: StoreDeletionMode) => void
}

/**
 * 매장 삭제 상세 모달 ("매장 삭제 추이" 섹션의 "자세히 보기")
 *
 * 선택 기간의 요약(삭제·복구·순감소), 사유별 증감(이번 vs 이전 기간), 삭제 매장 목록.
 * 섹션에서 next/dynamic + MountOnFirstOpen으로 지연 로드한다. 내부 상태가 없어 open=true로 처음 마운트되어도 그대로 동작.
 */
export function StoreDeletionDetailModal({
  open,
  onOpenChange,
  data,
  mode,
  onModeChange,
}: StoreDeletionDetailModalProps) {
  const currentCounts = countsFor(data.current.deleted, data.current.restoredOfDeleted, mode)
  const previousCounts = countsFor(data.previous.deleted, data.previous.restoredOfDeleted, mode)
  const currentTotal = sumCounts(currentCounts)
  const previousTotal = sumCounts(previousCounts)
  const currentDeletedAll = sumCounts(data.current.deleted)
  const reasonKeys = visibleReasonKeys(currentCounts, previousCounts)

  const entries = mode === "include" ? data.entries : data.entries.filter((entry) => entry.restoredAt === null)

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} mobileVariant="fullscreen">
      <ResponsiveModalContent className="sm:max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>매장 삭제 상세</ResponsiveModalTitle>
          <ResponsiveModalDescription>
            {data.current.label} · {data.previous.label}과 비교
          </ResponsiveModalDescription>
        </ResponsiveModalHeader>

        <div className="flex-1 overflow-y-auto px-4 pb-4 sm:px-1 sm:pb-1 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-gray-500 break-keep">
              {mode === "include" ? "나중에 복구된 삭제도 셉니다." : "나중에 복구된 삭제는 뺍니다."}
            </p>
            <SegmentedControl
              options={STORE_DELETION_MODES}
              value={mode}
              onChange={onModeChange}
              ariaLabel="복구된 삭제 포함 여부"
            />
          </div>

          {/* 요약 */}
          <div className="grid grid-cols-3 gap-2">
            <MiniStat
              label={`삭제 · ${data.current.shortLabel}`}
              value={`${currentTotal}건`}
              sub={`${data.previous.shortLabel} ${previousTotal}건 ${deltaArrow(currentTotal - previousTotal)}${formatDelta(currentTotal, previousTotal, false)}`}
            />
            <MiniStat
              label={`복구 · ${data.current.shortLabel}`}
              value={`${data.current.restorations}건`}
              sub={`${data.previous.shortLabel} ${data.previous.restorations}건`}
            />
            <MiniStat
              label="순감소"
              value={`${currentDeletedAll - data.current.restorations}곳`}
              sub="전체 삭제 − 복구"
            />
          </div>

          {/* 사유별 증감 */}
          <section aria-labelledby="deletion-reason-table-title">
            <h3 id="deletion-reason-table-title" className="mb-1 font-semibold text-gray-700">
              사유별 증감
            </h3>
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th scope="col" className="py-1.5 text-left font-medium">사유</th>
                  <th scope="col" className="py-1.5 text-right font-medium" title={data.current.label}>
                    {data.current.shortLabel}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium" title={data.previous.label}>
                    {data.previous.shortLabel}
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">증감</th>
                </tr>
              </thead>
              <tbody>
                {reasonKeys.map((key) => {
                  const diff = currentCounts[key] - previousCounts[key]
                  return (
                    <tr key={key} className="border-b border-gray-100">
                      <th scope="row" className="py-1.5 text-left font-normal text-gray-700">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-sm" style={{ backgroundColor: REASON_COLORS[key] }} aria-hidden />
                          {STORE_DELETION_REASON_LABELS[key]}
                        </span>
                      </th>
                      <td className="py-1.5 text-right tabular-nums text-gray-900">{currentCounts[key]}</td>
                      <td className="py-1.5 text-right tabular-nums text-gray-500">{previousCounts[key]}</td>
                      <td className="whitespace-nowrap py-1.5 text-right tabular-nums text-gray-700">
                        {deltaArrow(diff)} {formatDelta(currentCounts[key], previousCounts[key])}
                      </td>
                    </tr>
                  )
                })}
                <tr className="font-semibold">
                  <th scope="row" className="py-1.5 text-left text-gray-900">합계</th>
                  <td className="py-1.5 text-right tabular-nums text-gray-900">{currentTotal}</td>
                  <td className="py-1.5 text-right tabular-nums text-gray-500">{previousTotal}</td>
                  <td className="whitespace-nowrap py-1.5 text-right tabular-nums text-gray-900">
                    {deltaArrow(currentTotal - previousTotal)} {formatDelta(currentTotal, previousTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 삭제 매장 목록 */}
          <section aria-labelledby="deletion-entries-title">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 id="deletion-entries-title" className="font-semibold text-gray-700">
                {data.current.label} 삭제 매장 {entries.length}곳
                {data.entriesTotal > data.entries.length && (
                  <span className="ml-1 font-normal text-gray-400">(최근 {data.entries.length}건만 표시)</span>
                )}
              </h3>
              <Link
                href="/admin/deleted-stores"
                className="inline-flex shrink-0 items-center text-gray-500 hover:text-gray-900"
              >
                삭제 매장 관리
                <ChevronRight className="size-3.5" />
              </Link>
            </div>
            {entries.length === 0 ? (
              <p className="py-6 text-center text-gray-500">이 기간에 삭제된 매장이 없습니다</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {entries.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900" title={entry.storeName}>
                        {entry.storeName}
                      </p>
                      <p className="truncate text-gray-500" title={entry.storeAddress}>
                        {entry.storeAddress}
                      </p>
                    </div>
                    <div className="min-w-0 max-w-[55%] text-right break-keep">
                      <p className="text-gray-700">{formatStoreDeletionReason(entry.reason, entry.reasonDetail)}</p>
                      <p className="text-gray-400">
                        {entry.deletedAt}
                        {entry.deletedByName && ` · ${entry.deletedByName}`}
                        {entry.restoredAt && ` · ${entry.restoredAt} 복구됨`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.undatedCount > 0 && (
            <p className="text-[0.6875rem] text-gray-400">
              삭제일 기록이 없는 {data.undatedCount}건(기능 도입 전 삭제)은 집계에서 빠집니다.
            </p>
          )}
        </div>
      </ResponsiveModalContent>
    </ResponsiveModal>
  )
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-md border border-gray-100 px-2.5 py-2">
      <p className="truncate text-[0.6875rem] text-gray-500" title={label}>
        {label}
      </p>
      <p className="text-base font-semibold text-gray-900">{value}</p>
      <p className="truncate text-[0.625rem] text-gray-400" title={sub}>
        {sub}
      </p>
    </div>
  )
}
