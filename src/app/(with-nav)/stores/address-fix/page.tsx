import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { isViewer } from "@/lib/role-utils"
import { AddressFixClient } from "./address-fix-client"

/**
 * 매장 주소 정리 (일회용) — 시·구가 빠진 내 담당 매장의 주소를 추천 주소·주소 검색으로 고친다
 *
 * VIEWER는 일반 콘솔 접근이 차단되어 관리자 대시보드로 리다이렉트된다.
 */
export default async function AddressFixPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/?sessionExpired=true")
  }

  if (isViewer(session.user.role)) {
    redirect("/admin/dashboard")
  }

  return <AddressFixClient />
}
