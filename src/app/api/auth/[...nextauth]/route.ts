import type { NextRequest } from "next/server"
import { handlers } from "@/auth"
import { applySessionCookiePolicy } from "@/lib/session-policy"

export const { GET } = handlers

// 로그인 응답의 세션 쿠키를 로그인 방식(일반/자동)에 맞게 후처리한다
export async function POST(request: NextRequest) {
  return applySessionCookiePolicy(await handlers.POST(request))
}
