import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

import { siteConfig } from "@/lib/site";

// 폰트 파일을 읽어야 해서 Node 런타임을 쓴다(Edge는 fs를 못 쓴다).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIZE = { width: 1200, height: 630 };
const TITLE_MAX = 120;
const SUBTITLE_MAX = 80;

async function loadFont(weight: "Regular" | "Bold") {
  const file = path.join(
    process.cwd(),
    "node_modules/pretendard/dist/public/static",
    `Pretendard-${weight}.otf`,
  );
  return readFile(file);
}

/**
 * 게시물별 OG 이미지(SPEC 8장 SEO, `/api/og?title=…&subtitle=…`).
 * 정적 파일 규칙(opengraph-image.tsx)은 상위 폴더가 catch-all([...path])이라 쓸 수 없어서
 * (catch-all 바로 아래에 고정 세그먼트가 생겨 Next가 거부) 일반 라우트로 만든다.
 * 쿼리값은 화면에 보일 글자일 뿐 아무것도 실행하지 않으니 그대로 그려도 안전하다.
 * 한글이 보이도록 Pretendard 정적 글꼴을 직접 읽어 넣는다(Satori는 시스템 글꼴을 못 쓴다).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") ?? siteConfig.name).slice(0, TITLE_MAX);
  const subtitle = (searchParams.get("subtitle") ?? siteConfig.tagline).slice(0, SUBTITLE_MAX);

  const [regular, bold] = await Promise.all([loadFont("Regular"), loadFont("Bold")]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
          color: "#fff",
          fontFamily: "Pretendard",
        }}
      >
        <p style={{ fontSize: 28, opacity: 0.75, margin: 0, fontWeight: 400 }}>
          {siteConfig.name}
        </p>
        <h1
          style={{
            fontSize: title.length > 20 ? 52 : 64,
            fontWeight: 700,
            lineHeight: 1.3,
            margin: "24px 0 0",
          }}
        >
          {title}
        </h1>
        <p style={{ fontSize: 28, opacity: 0.7, marginTop: 24, fontWeight: 400 }}>{subtitle}</p>
      </div>
    ),
    {
      ...SIZE,
      fonts: [
        { name: "Pretendard", data: regular, weight: 400, style: "normal" },
        { name: "Pretendard", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
