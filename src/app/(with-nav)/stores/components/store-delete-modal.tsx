"use client"

import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
  ResponsiveModalDescription,
  ResponsiveModalFooter,
} from "@/components/ui/responsive-modal"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  STORE_DELETION_DETAIL_MAX,
  STORE_DELETION_REASONS,
  STORE_DELETION_REASON_LABELS,
  storeDeletionSchema,
  type StoreDeletionInput,
  type StoreDeletionReason,
} from "@/lib/store-deletion"
import type { Store } from "../hooks/use-stores"

interface StoreDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 삭제 대상 (닫히는 동안에도 내용이 유지되도록 부모가 마지막 대상을 넘겨준다) */
  store: Store | null
  onConfirm: (input: StoreDeletionInput) => void
  isLoading: boolean
}

/**
 * 매장 삭제 사유 선택 모달
 *
 * 사유(폐업/매장사유/양도/기타)를 고르고, 기타면 사유를 직접 입력한다.
 * stores-client에서 next/dynamic + MountOnFirstOpen으로 지연 로드하고, 열 때마다 key를 바꿔
 * 새로 마운트하므로 폼 초기화 effect가 없다 (open=true로 처음 마운트되어도 빈 폼에서 시작).
 */
export function StoreDeleteModal({
  open,
  onOpenChange,
  store,
  onConfirm,
  isLoading,
}: StoreDeleteModalProps) {
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<StoreDeletionInput>({
    resolver: zodResolver(storeDeletionSchema),
    defaultValues: { reason: undefined, detail: "" },
  })

  const reason = useWatch({ control, name: "reason" })
  const detail = useWatch({ control, name: "detail" }) ?? ""

  const onSubmit = (data: StoreDeletionInput) => {
    onConfirm({
      reason: data.reason,
      // 기타가 아니면 입력해 둔 내용은 보내지 않는다
      ...(data.reason === "OTHER" ? { detail: data.detail } : {}),
    })
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => {
        // 삭제 요청 중에는 닫지 않는다
        if (isLoading && !next) return
        onOpenChange(next)
      }}
      mobileVariant="sheet"
    >
      <ResponsiveModalContent className="sm:max-w-sm max-h-[90vh] overflow-hidden flex flex-col">
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>매장 삭제</ResponsiveModalTitle>
          <ResponsiveModalDescription>
            <strong>{store?.name}</strong> 매장을 삭제하는 사유를 선택해주세요.
          </ResponsiveModalDescription>
        </ResponsiveModalHeader>

        <form id="store-delete-form" onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto px-4 sm:px-1 space-y-3">
          <RadioGroup
            value={reason ?? ""}
            onValueChange={(value) =>
              setValue("reason", value as StoreDeletionReason, { shouldValidate: true })
            }
            className="grid grid-cols-2 gap-2"
            aria-label="삭제 사유"
            aria-invalid={!!errors.reason}
          >
            {STORE_DELETION_REASONS.map((value) => (
              <Label
                key={value}
                htmlFor={`delete-reason-${value}`}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-3 py-2.5 font-normal cursor-pointer transition-colors",
                  reason === value ? "border-primary bg-primary/5" : "border-gray-200 hover:bg-gray-50",
                )}
              >
                <RadioGroupItem value={value} id={`delete-reason-${value}`} />
                {STORE_DELETION_REASON_LABELS[value]}
              </Label>
            ))}
          </RadioGroup>
          {errors.reason && <p className="text-sm text-red-500">{errors.reason.message}</p>}

          {reason === "OTHER" && (
            <div className="space-y-1.5">
              <Label htmlFor="delete-reason-detail">기타 사유</Label>
              <Textarea
                id="delete-reason-detail"
                placeholder="삭제 사유를 입력하세요"
                maxLength={STORE_DELETION_DETAIL_MAX}
                autoFocus
                aria-invalid={!!errors.detail}
                {...register("detail")}
              />
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-red-500">{errors.detail?.message}</span>
                <span className="text-gray-400 shrink-0">
                  {detail.length}/{STORE_DELETION_DETAIL_MAX}
                </span>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-500 break-keep">
            품목·근무기록은 지워지지 않으며, 관리자가 &quot;삭제 매장&quot; 화면에서 복구할 수 있습니다.
          </p>
        </form>

        <ResponsiveModalFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            취소
          </Button>
          <Button
            type="submit"
            form="store-delete-form"
            variant="destructive"
            disabled={isLoading || !store || !reason}
          >
            {isLoading ? "삭제 중..." : "삭제"}
          </Button>
        </ResponsiveModalFooter>
      </ResponsiveModalContent>
    </ResponsiveModal>
  )
}
