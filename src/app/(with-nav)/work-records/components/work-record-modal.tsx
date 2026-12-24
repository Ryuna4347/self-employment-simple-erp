"use client"

import { useEffect, useState, useMemo, useRef } from "react"
import { useForm, useFieldArray, useWatch, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { format } from "date-fns"
import { ko } from "date-fns/locale"
import { Plus, X, MapPin, ImagePlus, Trash2 } from "lucide-react"
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
  ResponsiveModalFooter,
} from "@/components/ui/responsive-modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { SearchableDropdown, AmountInput } from "@/components/common"
import { apiClient } from "@/lib/api-client"
import { compressImage } from "@/lib/image-compression"
import { useDropdownState } from "@/hooks/use-dropdown-state"
import { useStores, type Store } from "@/app/(with-nav)/stores/hooks/use-stores"
import type { Role } from "@/generated/prisma/client"
import {
  useCreateWorkRecord,
  useUpdateWorkRecord,
  useWorkRecords,
  type WorkRecordResponse,
  type CollectionStatus,
} from "../hooks/use-work-records"

// 품목 스키마
const recordItemSchema = z.object({
  name: z.string().min(1, "품명을 입력해주세요"),
  amount: z.number().int().min(0, "금액을 입력해주세요"),
  quantity: z.number().int().min(1, "수량을 입력해주세요"),
})

// 근무기록 폼 스키마
const workRecordFormSchema = z.object({
  storeId: z.string().min(1, "매장을 선택해주세요"),
  storeName: z.string().optional(),
  storeAddress: z.string().optional(),
  paymentType: z.enum(["CASH", "ACCOUNT", "CARD"]),
  managerName: z.string().optional(),
  collectionStatus: z.enum(["UNCOLLECTED", "COLLECTED", "CLOSED"]),
  note: z.string().optional(),
  items: z.array(recordItemSchema),
}).superRefine((data, ctx) => {
  // 폐점/휴업이 아니면 최소 1개 품목이 필요합니다.
  if (data.collectionStatus !== "CLOSED" && data.items.length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "최소 1개 품목이 필요합니다",
      path: ["items"],
    })
  }
})
type WorkRecordFormData = z.infer<typeof workRecordFormSchema>

interface WorkRecordModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDate: Date
  editRecord?: WorkRecordResponse | null
  userRole: Role
  /** 본인 기록 목록의 조회 범위 (목록 화면과 같은 캐시를 쓰기 위해 전달, 일반 직원은 undefined) */
  ownRecordsUserId?: string
}

// 첨부 이미지 제한
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]
// 선택 가능한 원본 크기 (업로드 전에 압축하므로 서버 제한보다 크게 허용)
const MAX_ORIGINAL_IMAGE_SIZE = 20 * 1024 * 1024
// 업로드 API 제한 (압축 후 크기 기준)
const MAX_UPLOAD_IMAGE_SIZE = 5 * 1024 * 1024

// 결제방식 한글 변환
function formatPaymentType(type: string): string {
  const types: Record<string, string> = {
    CASH: "현금",
    ACCOUNT: "계좌이체",
    CARD: "카드",
  }
  return types[type] ?? type
}

export function WorkRecordModal({
  open,
  onOpenChange,
  selectedDate,
  editRecord,
  userRole,
  ownRecordsUserId,
}: WorkRecordModalProps) {
  // 수정 모드 확인 (애니메이션 중 라벨 변경 방지)
  const [internalEditRecord, setInternalEditRecord] = useState<WorkRecordResponse | null>(null)
  const isEditMode = !!internalEditRecord

  // 이미지 업로드 상태
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // 이미지 선택/삭제 순번: 압축이 끝나기 전에 다른 이미지를 고르거나 지우면 늦게 끝난 결과를 버린다
  const imageSelectSeqRef = useRef(0)

  // 매장 검색 상태 (공용 Hook 사용)
  const storeDropdown = useDropdownState()

  // 데이터 조회: 매장 목록은 추가 모드에서만 쓰므로 모달이 열려 있고 수정 모드가 아닐 때만 조회
  const { data: stores = [], isLoading: isLoadingStores } = useStores(undefined, {
    enabled: open && !editRecord,
  })

  // 선택한 날짜에 본인이 이미 등록한 매장 (추가 모드에서 중복 등록 안내용)
  // 첫 페이지(100건)만 확인하며, 빠진 매장은 서버가 409로 막는다
  const { data: ownRecords } = useWorkRecords(
    format(selectedDate, "yyyy-MM-dd"),
    ownRecordsUserId,
    undefined,
    { enabled: open && !editRecord },
  )
  const recordedStoreIds = useMemo(
    () => new Set(ownRecords?.pages.flatMap((page) => page.records.map((record) => record.storeId))),
    [ownRecords],
  )

  // Mutations
  const createMutation = useCreateWorkRecord()
  const updateMutation = useUpdateWorkRecord()
  const isLoading = createMutation.isPending || updateMutation.isPending

  // 매장 검색 필터링
  const filteredStores = useMemo(() => {
    if (!storeDropdown.searchTerm) return stores.slice(0, 10)
    return stores
      .filter(
        (store) =>
          store.name.toLowerCase().includes(storeDropdown.searchTerm.toLowerCase()) ||
          store.address.toLowerCase().includes(storeDropdown.searchTerm.toLowerCase())
      )
      .slice(0, 10)
  }, [stores, storeDropdown.searchTerm])

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    trigger,
    formState: { errors, isValid },
  } = useForm<WorkRecordFormData>({
    resolver: zodResolver(workRecordFormSchema),
    mode: "onChange",
    defaultValues: {
      storeId: "",
      storeName: "",
      storeAddress: "",
      paymentType: "CASH",
      managerName: "",
      collectionStatus: "UNCOLLECTED",
      note: "",
      items: [],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  })

  const collectionStatus = watch("collectionStatus")
  const storeId = watch("storeId")
  const isClosed = collectionStatus === "CLOSED"
  // 등록 직후 목록이 갱신되면서 닫히는 모달에 안내가 잠깐 뜨지 않도록 열려 있을 때만 판단
  const isAlreadyRecorded = open && !isEditMode && recordedStoreIds.has(storeId)

  // 수금 상태 비활성화 조건
  // - PENDING 수금 확인 요청에 묶인 기록은 USER가 어떤 상태로도 전환 불가
  // - 이전 미수가 남은 경우 USER가 COLLECTED로 직접 전환 불가
  const isInPendingRequest = userRole !== "ADMIN" && !!internalEditRecord?.pendingRequestId
  const isCollectedLocked =
    isInPendingRequest ||
    (userRole !== "ADMIN" && !!internalEditRecord?.hasPreviousUncollected)

  // useWatch는 값 변경 시 리렌더링을 트리거
  const watchedItems = useWatch({ control, name: "items" })

  // 모달 열릴 때 초기화
  useEffect(() => {
    if (open) {
      setInternalEditRecord(editRecord ?? null)
      storeDropdown.reset()
      // 이전에 열었을 때 진행 중이던 이미지 압축 결과는 버린다
      imageSelectSeqRef.current += 1
      setIsCompressing(false)
      setImageFile(null)

      if (editRecord) {
        // 수정 모드: 기존 데이터로 초기화
        reset({
          storeId: editRecord.storeId ?? "__legacy_work_record__",
          storeName: editRecord.storeNameSnapshot ?? editRecord.store?.name ?? "",
          storeAddress: editRecord.storeAddressSnapshot ?? editRecord.store?.address ?? "",
          paymentType: editRecord.paymentTypeSnapshot,
          managerName: editRecord.managerNameSnapshot ?? editRecord.store?.managerName ?? "",
          collectionStatus: editRecord.collectionStatus,
          note: editRecord.note ?? "",
          items: editRecord.items.map((item) => ({
            name: item.name,
            amount: item.amount,
            quantity: item.quantity,
          })),
        })
        setImagePreview(editRecord.imageUrl ?? null)
      } else {
        // 추가 모드: 빈 값으로 초기화
        reset({
          storeId: "",
          storeName: "",
          storeAddress: "",
          paymentType: "CASH",
          managerName: "",
          collectionStatus: "UNCOLLECTED",
          note: "",
          items: [],
        })
        setImagePreview(null)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dropdown reset은 open 변경 시에만 필요
  }, [open, editRecord, reset])

  // 휴업&폐업 선택 시 품목 초기화, 해제 시 이미지 초기화
  // 이미지는 "휴업&폐업 → 다른 상태"로 바뀔 때만 지운다. 모달이 열린 채로 처음 마운트되면
  // 첫 렌더는 폼 기본값(isClosed=false)이라, 열림 초기화 effect가 넣은 기존 첨부 이미지를 지우면 안 된다
  // (지워진 채 저장하면 서버에서 이미지가 삭제됨)
  const wasClosedRef = useRef(isClosed)
  useEffect(() => {
    const wasClosed = wasClosedRef.current
    wasClosedRef.current = isClosed

    if (isClosed && fields.length > 0) {
      setValue("items", [], { shouldValidate: true })
    }
    if (!isClosed && wasClosed) {
      imageSelectSeqRef.current += 1
      setIsCompressing(false)
      setImageFile(null)
      setImagePreview(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }, [isClosed, fields.length, setValue])

  // 매장 선택 핸들러
  const handleStoreSelect = (store: Store) => {
    // 폼 필드 자동 채움
    setValue("storeId", store.id, { shouldValidate: true })
    setValue("storeName", store.name)
    setValue("storeAddress", store.address)
    setValue("paymentType", store.PaymentType)
    setValue("managerName", store.managerName ?? "")
    storeDropdown.setSearchTerm(store.name)
    storeDropdown.setShowDropdown(false)

    // 매장 특이사항을 메모 기본값으로 채움 (추가 모드에서만, 등록 전 수정 가능)
    if (!isEditMode) {
      setValue("note", store.note ?? "")
    }

    // 매장 기본 품목 로드 (추가 모드에서만, 휴업&폐업이 아닐 때)
    if (!isEditMode && !isClosed && store.storeItems.length > 0) {
      const newItems = store.storeItems.map((item) => ({
        name: item.name,
        amount: item.amount,
        quantity: item.quantity,
      }))
      setValue("items", newItems)
    }

    trigger()
  }

  // 품목 추가 핸들러
  const handleAddItem = () => {
    append({ name: "", amount: 0, quantity: 1 })
  }

  // 품목 삭제 핸들러
  const handleRemoveItem = (index: number) => {
    remove(index)
  }

  // 총 금액 계산
  const totalAmount = (watchedItems ?? []).reduce((sum, item) => {
    return sum + (item.amount ?? 0)
  }, 0)

  // 이미지 선택 핸들러 (업로드 전에 리사이즈·압축해 업로드 시간을 줄인다)
  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // 원본 크기 제한 (압축하므로 업로드 제한보다 크게 허용)
    if (file.size > MAX_ORIGINAL_IMAGE_SIZE) {
      alert("파일 크기는 20MB 이하여야 합니다")
      return
    }

    // 타입 제한
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      alert("JPEG, PNG, WebP 이미지만 업로드할 수 있습니다")
      return
    }

    const seq = ++imageSelectSeqRef.current
    setIsCompressing(true)
    // 압축에 실패하면 원본으로 진행한다 (아래 업로드 제한에서 다시 확인)
    const compressed = await compressImage(file).catch(() => file)
    // 압축 중에 다른 이미지를 골랐거나 지웠으면 이 결과는 버린다
    if (seq !== imageSelectSeqRef.current) return
    setIsCompressing(false)

    // 업로드 API 제한 (압축 후 크기 기준)
    if (compressed.size > MAX_UPLOAD_IMAGE_SIZE) {
      alert("파일 크기는 5MB 이하여야 합니다")
      return
    }

    setImageFile(compressed)
    setImagePreview(URL.createObjectURL(compressed))
  }

  // 이미지 삭제 핸들러
  const handleImageRemove = () => {
    imageSelectSeqRef.current += 1
    setIsCompressing(false)
    setImageFile(null)
    setImagePreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  // 이미지 업로드
  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile) return null

    const formData = new FormData()
    formData.append("file", imageFile)

    const response = await apiClient<{ data: { url: string } }>("/api/upload", {
      method: "POST",
      body: formData,
    })

    return response.data.url
  }

  // 폼 제출 핸들러
  const handleFormSubmit = async (data: WorkRecordFormData) => {
    const dateStr = format(selectedDate, "yyyy-MM-dd")

    try {
      setIsUploading(true)

      // 이미지 업로드
      let imageUrl: string | null | undefined
      if (imageFile) {
        imageUrl = await uploadImage()
      } else if (imagePreview === null && internalEditRecord?.imageUrl) {
        // 기존 이미지 삭제
        imageUrl = null
      }

      if (isEditMode && internalEditRecord) {
        updateMutation.mutate(
          {
            id: internalEditRecord.id,
            collectionStatus: data.collectionStatus as CollectionStatus,
            note: data.note,
            items: isClosed ? [] : data.items,
            ...(imageUrl !== undefined && { imageUrl }),
          },
          { onSuccess: () => onOpenChange(false) }
        )
      } else {
        createMutation.mutate(
          {
            date: dateStr,
            storeId: data.storeId,
            collectionStatus: data.collectionStatus as CollectionStatus,
            note: data.note,
            items: isClosed ? [] : data.items,
            ...(imageUrl && { imageUrl }),
          },
          { onSuccess: () => onOpenChange(false) }
        )
      }
    } catch {
      alert("이미지 업로드에 실패했습니다")
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} mobileVariant="fullscreen">
      <ResponsiveModalContent
        className="sm:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ResponsiveModalHeader>
          <ResponsiveModalTitle>
            {isEditMode ? "근무기록 수정" : "근무기록 추가"}
          </ResponsiveModalTitle>
        </ResponsiveModalHeader>

        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          className="flex flex-col flex-1 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto space-y-4 px-4 sm:px-1">
          {/* 방문 일자 (읽기 전용) */}
          <div className="space-y-2">
            <Label>방문 일자</Label>
            <div className="px-3 py-2 bg-gray-50 rounded-md text-sm">
              {format(selectedDate, "yyyy년 M월 d일 (EEEE)", { locale: ko })}
            </div>
          </div>

          {/* 매장 검색 (추가 모드에서만) */}
          {!isEditMode && (
            <div className="space-y-2">
              <Label htmlFor="storeSearch">
                매장 선택 <span className="text-red-500">*</span>
              </Label>
              <SearchableDropdown
                id="storeSearch"
                searchTerm={storeDropdown.searchTerm}
                onSearchChange={storeDropdown.handleSearchChange}
                showDropdown={storeDropdown.showDropdown}
                onFocus={() => storeDropdown.setShowDropdown(true)}
                onBlur={storeDropdown.handleBlur}
                items={filteredStores}
                getItemKey={(store) => store.id}
                renderItem={(store) => (
                  <>
                    <p className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
                      {store.name}
                      {recordedStoreIds.has(store.id) && (
                        <span className="shrink-0 text-xs font-normal text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                          등록됨
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <MapPin className="size-3" />
                      {store.address}
                    </p>
                  </>
                )}
                onItemSelect={handleStoreSelect}
                placeholder="기존 매장을 검색하여 자동 입력..."
                emptyMessage={isLoadingStores ? "매장 목록을 불러오는 중..." : "검색 결과가 없습니다"}
              />
              {errors.storeId && (
                <p className="text-xs text-red-500">{errors.storeId.message}</p>
              )}
              {isAlreadyRecorded && (
                <p
                  role="alert"
                  className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3"
                >
                  이 날짜에 이미 근무기록이 등록된 매장입니다. 내용을 바꾸려면 목록에서 기존 기록을 수정해주세요.
                </p>
              )}
            </div>
          )}

          {/* 매장 정보 섹션 */}
          <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between">
              <Label className="text-base font-medium">매장 정보</Label>
            </div>

            {/* 수정 모드: 읽기 전용 */}
            {isEditMode ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">매장명</span>
                  <span className="font-medium">{watch("storeName")}</span>
                </div>
                {watch("storeAddress") && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">주소</span>
                    <span className="font-medium">{watch("storeAddress")}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-600">결제방식</span>
                  <span className="font-medium">{formatPaymentType(watch("paymentType"))}</span>
                </div>
                {watch("managerName") && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">담당자</span>
                    <span className="font-medium">{watch("managerName")}</span>
                  </div>
                )}
              </div>
            ) : storeId ? (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-gray-600">매장명</span>
                  <span className="font-medium text-right">{watch("storeName")}</span>
                </div>
                {watch("storeAddress") && (
                  <div className="flex justify-between gap-4">
                    <span className="text-gray-600">주소</span>
                    <span className="font-medium text-right">{watch("storeAddress")}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-gray-600">결제방식</span>
                  <span className="font-medium">{formatPaymentType(watch("paymentType"))}</span>
                </div>
                {watch("managerName") && (
                  <div className="flex justify-between gap-4">
                    <span className="text-gray-600">담당자</span>
                    <span className="font-medium text-right">{watch("managerName")}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500">매장을 검색하여 선택하세요.</p>
            )}
          </div>

          {/* 수금 상태 */}
          <div className="space-y-2">
            <Label>수금 상태</Label>
            <RadioGroup
              value={collectionStatus}
              onValueChange={(value) =>
                setValue("collectionStatus", value as CollectionStatus, { shouldValidate: true })
              }
              className="grid grid-cols-3 gap-2"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="UNCOLLECTED" id="uncollected" disabled={isInPendingRequest} />
                <Label
                  htmlFor="uncollected"
                  className={`font-normal ${isInPendingRequest ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer"}`}
                >
                  미수
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="COLLECTED" id="collected" disabled={isCollectedLocked} />
                <Label
                  htmlFor="collected"
                  className={`font-normal ${isCollectedLocked ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer"}`}
                >
                  수금 완료
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="CLOSED" id="closed" disabled={isInPendingRequest} />
                <Label
                  htmlFor="closed"
                  className={`font-normal ${isInPendingRequest ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer"}`}
                >
                  휴업&폐업
                </Label>
              </div>
            </RadioGroup>
            {isInPendingRequest && (
              <p className="text-xs text-amber-600">
                수금 확인 요청 중인 기록은 수금 상태를 변경할 수 없습니다.
              </p>
            )}
          </div>

          {/* 품목 섹션 (휴업&폐업이 아닐 때만) */}
          {isClosed ? (
            <div className="border-t border-gray-200 pt-4">
              <div className="text-center py-6 text-gray-400 text-sm bg-gray-50 rounded-lg">
                휴업&폐업 상태에서는 거래 품목이 없습니다
              </div>
            </div>
          ) : (
            <div className="border-t border-gray-200 pt-4">
              <div className="flex items-center justify-between mb-3">
                <Label>거래 품목</Label>
                <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>
                  <Plus className="size-4" />
                  품목 추가
                </Button>
              </div>

              {errors.items?.root && (
                <p className="text-sm text-red-500 mb-2">{errors.items.root.message}</p>
              )}

              <div className="space-y-3">
                {fields.map((field, index) => (
                  <div key={field.id} className="bg-gray-50 rounded-lg p-3 space-y-3">
                    <div className="grid grid-cols-12 gap-2 items-start">
                      {/* 품명 */}
                      <div className="col-span-5">
                        <Label className="text-xs text-gray-600">품명</Label>
                        <Input
                          placeholder="품목명 입력"
                          {...register(`items.${index}.name`)}
                          className="mt-1"
                          aria-invalid={!!errors.items?.[index]?.name}
                        />
                        {errors.items?.[index]?.name && (
                          <p className="text-xs text-red-500 mt-1">
                            {errors.items[index]?.name?.message}
                          </p>
                        )}
                      </div>

                      {/* 수량 */}
                      <div className="col-span-3">
                        <Label className="text-xs text-gray-600">수량</Label>
                        <Input
                          type="number"
                          min={1}
                          placeholder="1"
                          {...register(`items.${index}.quantity`, {
                            valueAsNumber: true,
                          })}
                          className="mt-1"
                          aria-invalid={!!errors.items?.[index]?.quantity}
                        />
                        {errors.items?.[index]?.quantity && (
                          <p className="text-xs text-red-500 mt-1">
                            {errors.items[index]?.quantity?.message}
                          </p>
                        )}
                      </div>

                      {/* 금액 */}
                      <div className="col-span-3">
                        <Label className="text-xs text-gray-600">금액</Label>
                        <Controller
                          control={control}
                          name={`items.${index}.amount`}
                          render={({ field }) => (
                            <AmountInput
                              placeholder="0"
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              className="mt-1"
                              aria-invalid={!!errors.items?.[index]?.amount}
                            />
                          )}
                        />
                        {errors.items?.[index]?.amount && (
                          <p className="text-xs text-red-500 mt-1">
                            {errors.items[index]?.amount?.message}
                          </p>
                        )}
                      </div>

                      {/* 삭제 버튼 */}
                      <div className="col-span-1 flex items-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleRemoveItem(index)}
                          className="text-red-500 hover:text-red-600 hover:bg-red-50 mt-6"
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}

                {fields.length === 0 && (
                  <div className="text-center py-6 text-gray-400 text-sm">
                    품목을 추가해주세요
                  </div>
                )}
              </div>

              {/* 총 금액 */}
              {fields.length > 0 && (
                <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-blue-900">총 금액</span>
                    <span className="text-lg font-bold text-blue-600">
                      {totalAmount.toLocaleString()}원
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 이미지 업로드 (휴업&폐업일 때만) */}
          {isClosed && (
            <div className="space-y-2">
              <Label>이미지 첨부</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelect}
                className="hidden"
              />
              {imagePreview ? (
                <div className="relative">
                  <img
                    src={imagePreview}
                    alt="첨부 이미지"
                    className="w-full max-h-48 object-contain rounded-lg border border-gray-200"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-sm"
                    onClick={handleImageRemove}
                    className="absolute top-2 right-2"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-400 transition-colors"
                >
                  <ImagePlus className="size-8 mx-auto text-gray-400 mb-2" />
                  <p className="text-sm text-gray-500">
                    {isCompressing ? "이미지 처리 중..." : "클릭하여 이미지 첨부"}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">JPEG, PNG, WebP / 최대 20MB (자동 압축)</p>
                </button>
              )}
            </div>
          )}

          {/* 메모 */}
          <div className="space-y-2">
            <Label htmlFor="note">특이사항</Label>
            <Textarea
              id="note"
              placeholder="메모를 입력하세요..."
              {...register("note")}
              rows={3}
            />
          </div>
          </div>

          <ResponsiveModalFooter className="gap-2 sm:gap-2 pt-4 border-t border-gray-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading || isUploading}
            >
              취소
            </Button>
            <Button type="submit" disabled={isLoading || isUploading || isCompressing || !isValid || isAlreadyRecorded}>
              {isLoading || isUploading || isCompressing ? "처리 중..." : isEditMode ? "수정 완료" : "등록"}
            </Button>
          </ResponsiveModalFooter>
        </form>
      </ResponsiveModalContent>
    </ResponsiveModal>
  )
}
