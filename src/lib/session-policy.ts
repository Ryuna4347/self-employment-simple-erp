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
/**
 * 자동 로그인: 토큰 만료 후에도 쿠키를 남겨 두는 시간 (초).
 * 로그인 여부는 토큰 만료로만 판단하며, 남은 쿠키는 만료 안내(hasSessionCookie)에만 쓰인다
 */
const REMEMBER_ME_COOKIE_GRACE = 30 * 24 * HOUR

/** 세션 쿠키 (운영 HTTPS는 __Secure- 접두사) */
const SESSION_COOKIE_PATTERN = /^((?:__Secure-)?authjs\.session-token)=([^;]*)/

/**
 * 요청에 세션 쿠키가 있는지 여부. 쿠키가 있는데 인증되지 않으면 세션이 만료된 것이다.
 * (직접 로그아웃했거나 로그인한 적이 없으면 쿠키가 없다)
 */
export function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(({ name, value }) => !!`${name}=${value}`.match(SESSION_COOKIE_PATTERN)?.[2])
}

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
 * - 자동 로그인: 만료 후 접속했을 때 안내할 수 있도록 Expires를 토큰 만료보다 늦춘다.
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
  if (!match) return cookie

  const [, name, token] = match
  // 값이 비어 있으면 로그아웃/무효 토큰의 삭제 쿠키이다.
  // 미들웨어에서는 화면을 여는 요청에만 보낸다. 열어 둔 탭의 prefetch·API 요청이 만료된 쿠키를
  // 먼저 지우면 이어지는 화면 이동에서 만료 여부를 알 수 없다.
  if (!token) return request && !isDocumentRequest(request) ? null : cookie

  const issued = await decodeSessionToken(token, name)
  const current = await decodeSessionToken(request?.cookies.get(name)?.value, name)
  if (issued && issued.exp === current?.exp) return null

  const sessionCookie = cookie.replace(/;\s*(?:Expires|Max-Age)=[^;]*/gi, "")
  if (!issued?.rememberMe || !issued.exp) return sessionCookie

  const expires = new Date((issued.exp + REMEMBER_ME_COOKIE_GRACE) * 1000)
  return `${sessionCookie}; Expires=${expires.toUTCString()}`
}

/** 주소 접속·새로고침처럼 브라우저가 화면을 여는 요청인지 (헤더가 없는 구형 브라우저는 화면 요청으로 본다) */
function isDocumentRequest(request: NextRequest): boolean {
  return (request.headers.get("sec-fetch-dest") ?? "document") === "document"
}

async function decodeSessionToken(token: string | undefined, salt: string): Promise<JWT | null> {
  if (!token) return null
  return decode({ token, secret: process.env.AUTH_SECRET ?? "", salt }).catch(() => null)
}
