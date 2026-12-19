import { expect, test } from "@playwright/test";

// 정식 오픈 점검: 모든 화면에 보안 헤더가 붙고 프레임워크 이름은 드러나지 않는다(next.config.ts).
test.describe("보안 헤더", () => {
  test.skip(({ isMobile }) => isMobile, "헤더 검사는 데스크톱에서만");

  for (const path of ["/", "/judge", "/login", "/robots.txt"]) {
    test(`${path}`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const h = res.headers();
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
      expect(h["x-powered-by"]).toBeUndefined();
    });
  }
});
