import type { NextRequest } from "next/server"
import { decode, encode, type JWT, type JWTEncodeParams } from "next-auth/jwt"

// =============================================================================
// 로그인 유지 정책 (Edge 호환 — Prisma/bcrypt import 금지)
// -----------------------------------------------------------------------------
// 일반 로그인: 세션 쿠키(브라우저 종료 시 삭제) + 토큰 12시간.
//             접속 시 남은 시간이 1시간 이하이면 만료 시각을 1시간 뒤로 미룬다.
// 자동 로그인: 7일 쿠키 + 토큰 7일. 접속하면 그 시점부터 7일로 연장한다.
//
// Auth.js는 요청마다 토큰을 다시 발급하고 쿠키에 항상 Expires를 붙이므로
//   - 토큰 만료는 jwt.encode(encodeSessionToken)에서
//   - 세션 쿠키 전환과 불필요한 재발급 제거는 응답 후처리(applySessionCookiePolicy)에서 결정한다.
// =============================================================================

const MINUTE = 60
const HOUR = 60 * MINUTE

/** 일반 로그인 토큰 유효 시간 (초) */
const STANDARD_MAX_AGE = 12 * HOUR
/** 일반 로그인: 남은 시간이 이 값 이하일 때만 연장 (초) */
const STANDARD_EXTEND_THRESHOLD = HOUR
/** 일반 로그인: 한 번에 연장하는 시간 (초) */
const STANDARD_EXTEND_BY = HOUR
/** 자동 로그인 유효 시간 (초). 이 기간 동안 접속이 없으면 로그아웃 */
export const REMEMBER_ME_MAX_AGE = 7 * 24 * HOUR
/** 자동 로그인: 마지막 연장 후 이 시간이 지나야 다시 연장 (초) */
const REMEMBER_ME_RENEW_INTERVAL = 10 * MINUTE

/** 세션 쿠키 (운영 HTTPS는 __Secure- 접두사) */
const SESSION_COOKIE_PATTERN = /^((?:__Secure-)?authjs\.session-token)=([^;]*)/

/** 발급할 토큰의 유효 시간(초). token.exp는 재발급 시에만 존재한다 (최초 로그인 시 없음) */
function getTokenMaxAge(token: JWT | undefined): number {
  const fullMaxAge = token?.rememberMe ? REMEMBER_ME_MAX_AGE : STANDARD_MAX_AGE
  if (typeof token?.exp !== "number") return fullMaxAge

  const remaining = token.exp - Math.floor(Date.now() / 1000)
  if (token.rememberMe) {
    return remaining > fullMaxAge - REMEMBER_ME_RENEW_INTERVAL ? remaining : fullMaxAge
  }
  if (remaining <= STANDARD_EXTEND_THRESHOLD) return remaining + STANDARD_EXTEND_BY

  // 정책 도입 전에 30일로 발급된 토큰도 12시간을 넘지 않게 줄인다
  return Math.min(remaining, fullMaxAge)
}

/** Auth.js jwt.encode 대체 — 로그인 방식에 따라 토큰 만료 시각을 정한다 */
export function encodeSessionToken(params: JWTEncodeParams): Promise<string> {
  return encode({ ...params, maxAge: getTokenMaxAge(params.token) })
}

/**
 * Auth.js 응답의 세션 쿠키를 로그인 방식에 맞게 후처리한다.
 * - 일반 로그인: Expires를 제거해 브라우저 종료 시 삭제되게 한다.
 * - request를 넘기면(미들웨어) 만료 시각이 그대로인 재발급 쿠키는 보내지 않는다.
 *   모든 응답에 쿠키를 실으면 로그아웃과 동시에 처리되던 응답이 삭제된 쿠키를 되살린다.
 */
export async function applySessionCookiePolicy(
  response: Response,
  request?: NextRequest
): Promise<Response> {
  const cookies = response.headers.getSetCookie()
  if (!cookies.some((cookie) => SESSION_COOKIE_PATTERN.test(cookie))) return response

  const result = new Response(response.body, response)
  result.headers.delete("set-cookie")
  for (const cookie of cookies) {
    const policyCookie = await toPolicyCookie(cookie, request)
    if (policyCookie) result.headers.append("set-cookie", policyCookie)
  }
  return result
}

async function toPolicyCookie(cookie: string, request?: NextRequest): Promise<string | null> {
  const match = cookie.match(SESSION_COOKIE_PATTERN)
  // 값이 비어 있으면 로그아웃/무효 토큰의 삭제 쿠키이므로 그대로 둔다
  if (!match?.[2]) return cookie

  const [, name, token] = match
  const issued = await decodeSessionToken(token, name)
  const current = await decodeSessionToken(request?.cookies.get(name)?.value, name)
  if (issued && issued.exp === current?.exp) return null

  return issued?.rememberMe
    ? cookie
    : cookie.replace(/;\s*(?:Expires|Max-Age)=[^;]*/gi, "")
}

async function decodeSessionToken(token: string | undefined, salt: string): Promise<JWT | null> {
  if (!token) return null
  return decode({ token, secret: process.env.AUTH_SECRET ?? "", salt }).catch(() => null)
}
