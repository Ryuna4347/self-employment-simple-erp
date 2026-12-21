import { z } from "zod"

/**
 * 매장 삭제 사유 (Prisma `StoreDeletionReason` enum과 같은 값)
 *
 * 클라이언트(삭제 모달·분석 화면)에서도 쓰므로 Prisma 클라이언트를 import하지 않는다.
 */
export const STORE_DELETION_REASONS = ["CLOSED", "STORE_REASON", "TRANSFERRED", "OTHER"] as const

export type StoreDeletionReason = (typeof STORE_DELETION_REASONS)[number]

/** 집계용 사유 키: 사유 기록이 없는 이력(기능 도입 전 삭제분)은 UNSPECIFIED */
export type StoreDeletionReasonKey = StoreDeletionReason | "UNSPECIFIED"

export const STORE_DELETION_REASON_KEYS: readonly StoreDeletionReasonKey[] = [
  ...STORE_DELETION_REASONS,
  "UNSPECIFIED",
]

export const STORE_DELETION_REASON_LABELS: Record<StoreDeletionReasonKey, string> = {
  CLOSED: "폐업",
  STORE_REASON: "매장사유",
  TRANSFERRED: "양도",
  OTHER: "기타",
  UNSPECIFIED: "기록 없음",
}

/** 기타 사유 최대 길이 */
export const STORE_DELETION_DETAIL_MAX = 200

/**
 * 매장 삭제 요청 body (`DELETE /api/stores/[id]`)
 *
 * - `OTHER`면 `detail` 필수 (앞뒤 공백 제거 후 1~200자)
 * - 그 외 사유의 `detail`은 무시 (서버에서 null로 저장)
 */
export const storeDeletionSchema = z
  .object({
    reason: z.enum(STORE_DELETION_REASONS, { message: "삭제 사유를 선택해주세요" }),
    detail: z
      .string()
      .trim()
      .max(STORE_DELETION_DETAIL_MAX, `사유는 ${STORE_DELETION_DETAIL_MAX}자 이하로 입력해주세요`)
      .optional(),
  })
  .refine((data) => data.reason !== "OTHER" || !!data.detail, {
    message: "기타 사유를 입력해주세요",
    path: ["detail"],
  })

export type StoreDeletionInput = z.infer<typeof storeDeletionSchema>

/** 사유 표시 문구: 기타는 직접 입력한 내용을 붙인다 ("기타 · 이전 개업") */
export function formatStoreDeletionReason(
  reason: StoreDeletionReason | null,
  detail: string | null,
): string {
  if (!reason) return STORE_DELETION_REASON_LABELS.UNSPECIFIED
  const label = STORE_DELETION_REASON_LABELS[reason]
  return reason === "OTHER" && detail ? `${label} · ${detail}` : label
}
