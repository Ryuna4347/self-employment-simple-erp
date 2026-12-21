import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // 프로덕션 브라우저 소스맵 미생성 (기본값이지만 원본 소스 노출 방지를 위해 명시)
  productionBrowserSourceMaps: false,
  // X-Powered-By: Next.js 헤더 제거 (프레임워크 노출 최소화)
  poweredByHeader: false,
  async headers() {
    return [
      {
        // 모든 페이지·API·정적 파일 — 검색 엔진/AI 수집 금지
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet, noimageindex",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
