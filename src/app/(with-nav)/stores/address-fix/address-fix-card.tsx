"use client"

import { memo } from "react"
import { CircleAlert, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ADDRESS_DETAIL_MAX_LENGTH } from "@/lib/store-address"
import { cn } from "@/lib/utils"
import type { AddressFixStore, AddressSuggestion } from "./use-address-fix"

interface AddressFixCardProps {
  store: AddressFixStore
  no: number
  /** undefined: 찾는 중이거나 불러오지 못함, null: 추천 없음 */
  suggestion: AddressSuggestion | null | undefined
  isSuggesting: boolean
  /** 주소 검색으로 직접 찾은 주소 */
  foundAddress?: string
  /** 선택된 주소 (없으면 빈 문자열) */
  picked: string
  detail: string
  error?: string
  disabled: boolean
  onPick: (storeId: string, address: string) => void
  onDetailChange: (storeId: string, detail: string) => void
  onSearch: (store: AddressFixStore) => void
}

/** 오류가 난 매장으로 스크롤할 때 쓰는 요소 ID */
export function addressFixCardId(storeId: string): string {
  return `address-fix-${storeId}`
}

/** 스크롤로 카드가 많이 쌓이므로 memo로 감싸 바뀐 카드만 다시 그린다 */
export const AddressFixCard = memo(function AddressFixCard({
  store,
  no,
  suggestion,
  isSuggesting,
  foundAddress,
  picked,
  detail,
  error,
  disabled,
  onPick,
  onDetailChange,
  onSearch,
}: AddressFixCardProps) {
  const cardId = addressFixCardId(store.id)
  const options = [
    ...(suggestion ? [{ address: suggestion.address, source: "카카오", sourceClass: "bg-amber-100 text-amber-800" }] : []),
    ...(foundAddress && foundAddress !== suggestion?.address
      ? [{ address: foundAddress, source: "직접 검색", sourceClass: "bg-blue-100 text-blue-800" }]
      : []),
  ]
  // 중간저장된 선택인데 그사이 추천이 달라졌거나 추천을 불러오지 못한 경우에도 선택한 주소를 보여 준다
  if (picked && !isSuggesting && !options.some((option) => option.address === picked)) {
    options.push({ address: picked, source: "전에 선택", sourceClass: "bg-gray-200 text-gray-800" })
  }

  let hint = ""
  if (!isSuggesting && options.length === 0) {
    hint = "찾은 추천 주소가 없어요. 주소 검색으로 찾아 주세요."
  } else if (suggestion && !suggestion.confident && !picked) {
    hint = "확실하지 않은 추천이에요. 맞으면 눌러서 선택하고, 다르면 검색해 주세요."
  }

  return (
    <section
      id={cardId}
      tabIndex={-1}
      aria-labelledby={`${cardId}-name`}
      className={cn(
        "scroll-mt-24 space-y-3.5 rounded-lg border bg-white p-4 shadow-sm outline-none",
        error ? "border-red-600 ring-1 ring-red-600" : "border-gray-200",
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <h2 id={`${cardId}-name`} className="font-semibold text-gray-900 break-keep [overflow-wrap:anywhere]">
            <span className="text-gray-500">{no}.</span> {store.name}
          </h2>
          {!store.isMine && (
            <span className="mt-0.5 flex-shrink-0 rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
              담당자 없음
            </span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-gray-600 [overflow-wrap:anywhere]">현재 주소: {store.address}</p>
      </div>

      {error && (
        <p role="alert" className="flex gap-2 rounded-md bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
          <CircleAlert className="mt-px size-[18px] flex-shrink-0" />
          {error}
        </p>
      )}

      <div className="space-y-2">
        <p id={`${cardId}-options`} className="text-sm font-medium text-gray-900">
          추천 주소
        </p>
        {hint && <p className="text-[0.8125rem] text-gray-600 break-keep">{hint}</p>}
        {isSuggesting && (
          <p className="flex min-h-[4.25rem] items-center gap-2.5 rounded-md border border-dashed border-gray-300 bg-gray-50 px-3 text-sm text-gray-600">
            <Loader2 className="size-[18px] animate-spin" />
            추천 주소를 찾고 있어요
          </p>
        )}
        {options.length > 0 && (
          <RadioGroup
            value={picked}
            onValueChange={(address) => onPick(store.id, address)}
            disabled={disabled}
            aria-labelledby={`${cardId}-options`}
            className="gap-2"
          >
            {options.map((option, index) => (
              <Label
                key={option.address}
                htmlFor={`${cardId}-option-${index}`}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 leading-normal",
                  picked === option.address ? "border-gray-900 bg-gray-50" : "border-gray-200 hover:bg-gray-50",
                )}
              >
                <RadioGroupItem id={`${cardId}-option-${index}`} value={option.address} className="mt-0.5 bg-white" />
                <span className="min-w-0 space-y-1">
                  <span className="block font-medium text-gray-900 [overflow-wrap:anywhere]">{option.address}</span>
                  <span className={cn("inline-block rounded px-1.5 py-0.5 text-xs font-medium", option.sourceClass)}>
                    {option.source}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        )}
        <Button type="button" variant="outline" className="h-11 w-full" disabled={disabled} onClick={() => onSearch(store)}>
          <Search className="size-4" />
          {options.length > 0 ? "다른 주소 검색" : "주소 검색"}
        </Button>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${cardId}-detail`} className="text-gray-900">
          층·호수 (선택)
        </Label>
        <Input
          id={`${cardId}-detail`}
          className="h-11"
          value={detail}
          maxLength={ADDRESS_DETAIL_MAX_LENGTH}
          disabled={disabled}
          onChange={(e) => onDetailChange(store.id, e.target.value)}
          placeholder="예: 1층 101호"
        />
      </div>
    </section>
  )
})
