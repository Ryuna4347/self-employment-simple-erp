import type { MetadataRoute } from "next"
import { AI_BOT_USER_AGENTS, AI_ROBOTS_ONLY_TOKENS } from "@/lib/ai-crawlers"

// 사내 ERP — 검색 엔진/AI 크롤러 모두 수집 금지
// (AI 봇은 * 그룹만으로도 막히지만, 봇별 그룹을 우선 적용하는 크롤러를 위해 명시적으로 나열)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [...AI_BOT_USER_AGENTS, ...AI_ROBOTS_ONLY_TOKENS],
        disallow: "/",
      },
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  }
}
