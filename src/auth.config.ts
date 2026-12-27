import type { NextAuthConfig } from "next-auth"
import { NextResponse } from "next/server"
import { ApiErrors } from "@/lib/api-response"
import { encodeSessionToken, hasSessionCookie, REMEMBER_ME_MAX_AGE } from "@/lib/session-policy"

// Edge 호환 설정 (Prisma, bcrypt 제외)
export const authConfig = {
  pages: {
    signIn: "/",
  },
  // 미들웨어도 요청마다 토큰을 재발급하므로 만료 정책은 반드시 이 공용 설정에 둔다.
  // (auth.ts에만 두면 미들웨어가 Auth.js 기본값 30일로 덮어쓴다)
  // maxAge는 상한(자동 로그인 기준)이고, 일반 로그인은 encode와 쿠키 후처리에서 줄인다.
  session: {
    strategy: "jwt",
    maxAge: REMEMBER_ME_MAX_AGE,
  },
  jwt: {
    encode: encodeSessionToken,
  },
  callbacks: {
    authorized({ auth, request }) {
      const { nextUrl } = request
      // Edge Runtime에서는 auth.user가 빈 객체 {}로 전달됨
      // user.id 체크는 불가하므로 user 존재 여부만 확인
      // 상세 검증은 (authenticated) layout에서 수행
      const isLoggedIn = !!auth?.user
      const pathname = nextUrl.pathname
      // 세션 쿠키가 있는데 인증되지 않았으면 만료된 것이므로 로그인 화면에서 안내한다
      const isExpired = !isLoggedIn && hasSessionCookie(request)
      const expiredUrl = new URL("/?sessionExpired=true", nextUrl)

      // 로그인 페이지 접근 시: 이미 로그인된 사용자는 메인으로 리다이렉트
      // 단, sessionExpired=true인 경우는 세션 만료로 리다이렉트된 것이므로 로그인 페이지 표시
      if (pathname === "/") {
        const isSessionExpired =
          nextUrl.searchParams.get("sessionExpired") === "true"
        if (isLoggedIn && !isSessionExpired) {
          return NextResponse.redirect(new URL("/work-records", nextUrl))
        }
        if (isExpired && !isSessionExpired) {
          return NextResponse.redirect(expiredUrl)
        }
        // 로그인 페이지는 비로그인 사용자 또는 세션 만료 사용자에게 허용
        return true
      }

      if (!isLoggedIn) {
        // API는 401로 응답해야 클라이언트의 전역 401 처리가 동작한다.
        // (리다이렉트하면 로그인 페이지 HTML 200을 성공 응답으로 오인한다)
        if (pathname.startsWith("/api/")) {
          return ApiErrors.unauthorized("로그인이 필요합니다")
        }
        // 비로그인 시 로그인 페이지로 (callbackUrl 없이)
        return NextResponse.redirect(isExpired ? expiredUrl : new URL("/", nextUrl))
      }

      // 관리자 전용 경로 체크
      // JWT의 role 체크 (Edge에서는 token 직접 접근 불가, 별도 처리 필요)
      // 상세 권한 체크는 각 페이지/API에서 수행
      return true
    },
  },
  providers: [],
} satisfies NextAuthConfig
