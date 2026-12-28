import type { Prisma, Role } from "@/generated/prisma/client"

/**
 * 주소 정리 대상으로 볼 수 있는 매장 범위
 * - 모두: 내가 담당하는 매장
 * - 관리자: 담당자가 없는 매장도 포함 (아무 목록에도 나오지 않는 매장이 없도록)
 */
export function addressFixScope(user: { id: string; role: Role }): Prisma.StoreWhereInput {
  return {
    isDeleted: false,
    OR: [
      { assignedUserId: user.id },
      ...(user.role === "ADMIN" ? [{ assignedUserId: null }, { assignedUser: { isDeleted: true } }] : []),
    ],
  }
}
