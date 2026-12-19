import type { NextConfig } from "next";

/**
 * 모든 응답에 붙이는 보안 헤더(정식 오픈 점검).
 * - 스크립트·스타일 출처를 막는 전체 CSP는 Next.js 인라인 스크립트·BlockNote와 충돌할 수 있어
 *   넣지 않고, 깨질 위험이 없는 지시어만 둔다.
 * - HSTS는 Vercel이 이미 붙인다.
 */
const securityHeaders = [
  // 다른 사이트가 이 사이트를 프레임에 넣지 못하게(클릭재킹 방지). 우리가 YouTube를 넣는 것과는 무관
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  // 응답 헤더에 프레임워크 이름(x-powered-by: Next.js)을 드러내지 않는다
  poweredByHeader: false,
  // 공지사항은 AI소식으로 바뀌었다(D13). 예전 주소·공유 링크를 새 주소로 보낸다.
  async redirects() {
    return [
      { source: "/notice", destination: "/ai-news", permanent: true },
      { source: "/notice/:path*", destination: "/ai-news/:path*", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  experimental: {
    serverActions: {
      // 온라인 저지 관리자 문제 저장·JSON 일괄 업로드(테스트케이스 1개 최대 1MB) 때문에 기본 1MB에서 늘린다.
      // Vercel 함수 요청 한도(4.5MB)보다 작게 둔다. lib/judge/problem-schema.ts의 ADMIN_UPLOAD_MAX_BYTES와 맞춘다.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
