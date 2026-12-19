import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
  userClient,
} from "./helpers/supabase";

// 1x1 PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const paragraph = (text: string) => ({
  type: "paragraph",
  props: {},
  content: [{ type: "text", text, styles: {} }],
  children: [],
});
const heading = (level: number, text: string) => ({
  type: "heading",
  props: { level },
  content: [{ type: "text", text, styles: {} }],
  children: [],
});

/** AI소식(블로그형 게시판, F-18·D13). 시드의 /ai-news 메뉴(교사 이상 작성)를 그대로 쓴다. */
test.describe("AI소식", () => {
  test.skip(!hasSupabase, "Supabase 환경변수가 필요합니다");
  test.describe.configure({ mode: "serial" });

  const tag = randomSuffix().slice(-6);
  const postTitle = `AI 윤리 트렌드 ${tag}`;
  const summary = `학생이 알아야 할 AI 윤리 소식 요약 ${tag}`;
  const commentText = `좋은 글 감사합니다 ${tag}`;
  let menuId: string;
  let postHref: string;
  const users: string[] = [];

  async function member(overrides: Record<string, unknown> = {}) {
    const user = await createMember(overrides);
    users.push(user.id);
    return user;
  }

  async function login(page: Page, baseURL: string, overrides: Record<string, unknown> = {}) {
    const user = await member(overrides);
    await loginAs(page.context(), user.email, baseURL);
    return user;
  }

  test.beforeAll(async () => {
    const { data } = await adminClient()
      .from("menus")
      .select("id, board_layout, board_write_role")
      .eq("slug", "ai-news")
      .single();
    expect(data).toMatchObject({ board_layout: "blog", board_write_role: "teacher" });
    menuId = data!.id;
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (users.length) {
      await db.from("posts").delete().in("author_id", users);
      const { data: files } = await db
        .from("attachments")
        .select("storage_path")
        .in("uploaded_by", users);
      const paths = (files ?? []).map((f) => f.storage_path);
      if (paths.length) await db.storage.from("post-files").remove(paths);
      await db.from("attachments").delete().in("uploaded_by", users);
    }
    for (const id of users) await deleteTestUser(id);
  });

  test("/notice는 /ai-news로, 헤더 메뉴는 AI소식", async ({ page, isMobile }) => {
    await page.goto("/notice");
    await expect(page).toHaveURL(/\/ai-news$/);
    await expect(page.getByRole("heading", { level: 1, name: "AI소식" })).toBeVisible();
    // 모바일은 헤더 메뉴가 접혀 있다
    if (!isMobile) {
      await expect(page.getByRole("banner").getByRole("link", { name: "AI소식" })).toBeVisible();
    }
  });

  test("교사: 카테고리·요약·대표 이미지·소제목·인용을 넣어 글을 쓰면 블로그 목록에 보인다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, "데스크톱에서만");
    const teacher = await login(page, baseURL!, { role: "teacher" });
    await page.goto("/ai-news");
    await page.getByRole("link", { name: "글쓰기", exact: true }).click();
    await expect(page).toHaveURL(/\/ai-news\/submit$/);

    // 카테고리를 고르지 않으면 저장하지 않는다
    await page.getByLabel("제목").fill(postTitle);
    await page.getByRole("button", { name: "게시" }).click();
    await expect(page.getByText("카테고리를 골라 주세요.")).toBeVisible();

    await page.getByText("AI 윤리", { exact: true }).click();
    await page.getByLabel("요약 (선택)").fill(summary);
    await page
      .getByLabel("대표 이미지 (선택)")
      .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByAltText("대표 이미지 미리 보기")).toHaveAttribute(
      "src",
      new RegExp(`/post-files/board/${teacher.id}/`),
    );

    await page.locator(".bn-editor").click();
    await page.keyboard.type("# 왜 중요할까");
    await page.keyboard.press("Enter");
    await page.keyboard.type("> 기술은 사람을 위해 쓰여야 한다");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("본문 문단입니다.");
    await page.keyboard.press("Enter");
    // 다른 곳에서 복사한 마크다운(### 3단계 제목)을 붙여 넣어도 저장된다(제목 2로 맞춘다)
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "### 붙여 넣은 제목\n\n붙여 넣은 문단");
      document
        .querySelector(".bn-editor [contenteditable=true], .bn-editor[contenteditable=true]")
        ?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
    });
    await expect(page.locator(".bn-editor")).toContainText("붙여 넣은 문단");

    await page.getByRole("button", { name: "게시" }).click();
    await expect(page).toHaveURL(/\/ai-news\/post-[0-9a-f]{6}$/);
    postHref = new URL(page.url()).pathname;

    const article = page.getByRole("article", { name: postTitle });
    await expect(article.getByText("AI 윤리", { exact: true })).toBeVisible();
    await expect(article.getByText(summary)).toBeVisible();
    // 에디터의 "제목 1"은 글 제목(h1) 아래 h2로 그린다
    await expect(article.getByRole("heading", { level: 2, name: "왜 중요할까" })).toBeVisible();
    await expect(article.locator("blockquote")).toContainText("기술은 사람을 위해");
    await expect(article.getByRole("heading", { level: 3, name: "붙여 넣은 제목" })).toBeVisible();
    await expect(article.locator("img").first()).toHaveAttribute(
      "src",
      new RegExp(`/post-files/board/${teacher.id}/`),
    );
    // 작성자(교사)에게는 고정 버튼이 없다(관리자만)
    await expect(article.getByRole("button", { name: "고정", exact: true })).toHaveCount(0);

    // 목록: 카테고리 칩·작성자·요약·썸네일
    await page.goto("/ai-news");
    const row = page.getByRole("article").filter({ hasText: postTitle });
    await expect(row.getByText("AI 윤리", { exact: true })).toBeVisible();
    await expect(row.getByText(summary)).toBeVisible();
    await expect(row.locator("img")).toHaveAttribute(
      "src",
      new RegExp(`/post-files/board/${teacher.id}/`),
    );

    // 카테고리 필터
    const nav = page.getByRole("navigation", { name: "카테고리" });
    await nav.getByRole("link", { name: "AI 윤리" }).click();
    await expect(page).toHaveURL(/category=AI%20%EC%9C%A4%EB%A6%AC/);
    await expect(page.getByRole("article").filter({ hasText: postTitle })).toBeVisible();
    await nav.getByRole("link", { name: "생성형 AI" }).click();
    await expect(page).toHaveURL(/category=/);
    await expect(page.getByRole("article").filter({ hasText: postTitle })).toHaveCount(0);

    // 수정 화면에 카테고리·요약·대표 이미지가 그대로 있다
    await page.goto(`${postHref}/edit`);
    await expect(page.getByRole("radio", { name: "AI 윤리" })).toBeChecked();
    await expect(page.getByLabel("요약 (선택)")).toHaveValue(summary);
    await expect(page.getByAltText("대표 이미지 미리 보기")).toBeVisible();
  });

  test("학생: 글쓰기는 못 하고 댓글은 달 수 있으며, 최신 댓글에 보인다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, "데스크톱에서만");
    const student = await login(page, baseURL!);
    await page.goto("/ai-news");
    await expect(page.getByRole("link", { name: "글쓰기", exact: true })).toHaveCount(0);
    await page.goto("/ai-news/submit");
    await expect(page.getByText("이 게시판에 글을 쓸 수 있는 등급이 아닙니다.")).toBeVisible();

    // DB(RLS)에서도 거부
    const db = await userClient(student.email);
    const { error } = await db.rpc("create_board_post", {
      p_menu_id: menuId,
      p_slug: `post-${tag}s`,
      p_title: "학생 글",
      p_content: [paragraph("x")],
      p_content_text: "x",
      p_upload_paths: [],
      p_category: "AI 윤리",
    });
    expect(error).not.toBeNull();

    await page.goto(postHref);
    await page.getByRole("textbox", { name: "댓글 쓰기" }).fill(commentText);
    await page.getByRole("button", { name: "댓글", exact: true }).click();
    await expect(page.getByRole("list", { name: "댓글 목록" })).toContainText(commentText);

    await page.goto("/ai-news");
    const recent = page.getByRole("region", { name: "최신 댓글" });
    await expect(recent).toContainText(commentText);
    await expect(recent).toContainText(postTitle);
    await expect(page.getByRole("region", { name: "인기 있는 글" })).toContainText(postTitle);
  });

  test("관리자만 고정할 수 있고, 고정글은 맨 위에 '공지'로 보인다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, "데스크톱에서만");
    // 교사(작성자)도 DB에서 고정을 바꿀 수 없다
    const { data: post } = await adminClient()
      .from("posts")
      .select("id, author_id")
      .eq("menu_id", menuId)
      .eq("title", postTitle)
      .single();
    const { data: author } = await adminClient()
      .from("profiles")
      .select("email")
      .eq("id", post!.author_id!)
      .single();
    const teacherDb = await userClient(author!.email);
    const { error } = await teacherDb.from("posts").update({ is_pinned: true }).eq("id", post!.id);
    expect(error).not.toBeNull();

    await login(page, baseURL!, { role: "admin" });
    await page.goto(postHref);
    const article = page.getByRole("article", { name: postTitle });
    await article.getByRole("button", { name: "고정", exact: true }).click();
    await expect(article.getByRole("button", { name: "고정 해제" })).toBeVisible();

    await page.goto("/ai-news");
    const first = page.getByRole("list", { name: "AI소식 글 목록" }).getByRole("article").first();
    await expect(first).toContainText(postTitle);
    await expect(first.getByText("공지", { exact: true })).toBeVisible();
    // 고정글은 카테고리를 걸러도 위에 남는다
    await page.goto(`/ai-news?category=${encodeURIComponent("생성형 AI")}`);
    await expect(page.getByRole("article").filter({ hasText: postTitle })).toBeVisible();
  });

  test("DB: 블로그 본문·카테고리·대표 이미지 검사, 피드형 게시판은 소제목 거부", async () => {
    const teacher = await member({ role: "teacher" });
    const db = await userClient(teacher.email);
    const base = {
      p_menu_id: menuId,
      p_title: "DB 검사",
      p_content_text: "x",
      p_upload_paths: [],
    };
    // 제목 3단계는 거부(블로그 소제목은 제목 1·2까지)
    let res = await db.rpc("create_board_post", {
      ...base,
      p_slug: `post-${tag}a`,
      p_content: [heading(3, "작은 제목")],
      p_category: "AI 윤리",
    });
    expect(res.error?.message).toContain("소제목은 제목 1·2까지만");
    // 목록에 없는 카테고리는 거부
    res = await db.rpc("create_board_post", {
      ...base,
      p_slug: `post-${tag}b`,
      p_content: [heading(2, "소제목")],
      p_category: "없는 카테고리",
    });
    expect(res.error?.message).toContain("카테고리");
    // 남의(외부) 이미지는 대표 이미지로 못 쓴다
    res = await db.rpc("create_board_post", {
      ...base,
      p_slug: `post-${tag}c`,
      p_content: [heading(2, "소제목")],
      p_category: "AI 윤리",
      p_cover_image: "https://example.com/a.png",
    });
    expect(res.error?.message).toContain("대표 이미지");

    // 피드형 게시판(학생 작성)에서는 소제목 블록을 여전히 거부한다
    const admin = adminClient();
    const slug = `e2e-${randomSuffix()}`;
    const { data: feed } = await admin
      .from("menus")
      .insert({ slug, title: `피드${slug.slice(-4)}`, type: "board", board_write_role: "student" })
      .select("id")
      .single();
    try {
      const student = await member();
      const studentDb = await userClient(student.email);
      const r = await studentDb.rpc("create_board_post", {
        p_menu_id: feed!.id,
        p_slug: `post-${tag}d`,
        p_title: "피드 글",
        p_content: [heading(2, "소제목")],
        p_content_text: "소제목",
        p_upload_paths: [],
      });
      expect(r.error?.message).toContain("쓸 수 없는 블록");
    } finally {
      await admin.from("posts").delete().eq("menu_id", feed!.id);
      await admin.from("menus").delete().eq("id", feed!.id);
    }
  });

  test("접근성(axe)·390px에서 가로 넘침 없음", async ({ page }) => {
    if (!postHref) {
      // 모바일 프로젝트는 앞 테스트(데스크톱 전용)를 건너뛰므로 글을 직접 만든다.
      const author = await member({ role: "teacher" });
      const slug = `post-${randomSuffix().slice(-6)}`;
      const { error } = await adminClient()
        .from("posts")
        .insert({
          menu_id: menuId,
          slug,
          title: `모바일 점검 ${tag}`,
          status: "published",
          author_id: author.id,
          category: "AI 도구",
          summary: "390px 화면 점검용 글",
          content: [heading(2, "소제목"), paragraph("본문")],
          content_text: "소제목 본문",
        });
      expect(error).toBeNull();
      postHref = `/ai-news/${slug}`;
    }
    for (const path of ["/ai-news", postHref]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
