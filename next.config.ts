import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // 온라인 저지 관리자 문제 저장·JSON 일괄 업로드(테스트케이스 1개 최대 1MB) 때문에 기본 1MB에서 늘린다.
      // Vercel 함수 요청 한도(4.5MB)보다 작게 둔다. lib/judge/problem-schema.ts의 ADMIN_UPLOAD_MAX_BYTES와 맞춘다.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
