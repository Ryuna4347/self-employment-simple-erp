// =============================================================================
// AI 크롤러 / AI 에이전트 차단 목록
// -----------------------------------------------------------------------------
// - robots.ts: 아래 토큰 전부를 Disallow: / 로 명시 (robots.txt 는 권고 사항이라 지키는 봇에만 효과)
// - middleware.ts: 실제 User-Agent 로 접속하는 봇은 403 으로 차단 (robots.txt 를 무시하는 경우 대비)
//
// 출처: 각 운영사 문서 및 공개 크롤러 목록. 새 봇이 생기면 여기에 추가한다.
// =============================================================================

/** 실제 User-Agent 문자열에 포함되는 AI 봇 토큰 (대소문자 무시, 부분 일치) */
export const AI_BOT_USER_AGENTS = [
  // OpenAI
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  // Anthropic
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  // Perplexity
  "PerplexityBot",
  "Perplexity-User",
  // Google (Gemini 등 AI 에이전트 브라우징)
  "Google-CloudVertexBot",
  // Meta
  "meta-externalagent",
  "meta-externalfetcher",
  "FacebookBot",
  // ByteDance
  "Bytespider",
  // 기타 AI 학습/검색용 크롤러
  "CCBot",
  "Amazonbot",
  "cohere-ai",
  "cohere-training-data-crawler",
  "MistralAI-User",
  "DuckAssistBot",
  "AI2Bot",
  "Diffbot",
  "YouBot",
  "Timpibot",
  "ImagesiftBot",
  "omgili",
] as const

/**
 * robots.txt 전용 토큰 — 별도 크롤러가 아니라 "AI 학습에 쓰지 말라"는 의사 표시용.
 * (예: Google-Extended 를 막아도 Googlebot 검색 색인에는 영향 없음)
 */
export const AI_ROBOTS_ONLY_TOKENS = ["Google-Extended", "Applebot-Extended"] as const

const AI_BOT_PATTERN = new RegExp(
  AI_BOT_USER_AGENTS.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "i"
)

/** User-Agent 가 알려진 AI 봇인지 판별 */
export function isAiBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false
  return AI_BOT_PATTERN.test(userAgent)
}
