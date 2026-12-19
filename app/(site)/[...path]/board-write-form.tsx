"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, X } from "lucide-react";
import { useCallback, useId, useRef, useState, useTransition } from "react";

import { useUnsavedChangesWarning } from "@/components/editor/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BLOG_SUMMARY_MAX, BOARD_TITLE_MAX } from "@/lib/board/content";
import { POST_FILES_BUCKET } from "@/lib/posts/constants";
import type { Block } from "@/lib/posts/content";
import { categoryChipClass } from "@/lib/settings/ai-news";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

import {
  confirmBoardUpload,
  createBoardPost,
  requestBoardUpload,
  updateBoardPost,
} from "./write-actions";

const BoardEditor = dynamic(() => import("@/components/editor/board-editor"), {
  ssr: false,
  loading: () => <p className="py-10 text-center text-muted-foreground">에디터를 불러오는 중…</p>,
});

type Field = "title" | "category" | "summary" | "coverImage";

/** 블로그형 게시판(F-18) 글쓰기에만 있는 칸 */
export type BlogFormOptions = {
  categories: string[];
  initialCategory?: string | null;
  initialSummary?: string | null;
  initialCoverImage?: string | null;
};

/**
 * 게시판 글쓰기·수정 폼(F-08). 임시 저장 없이 바로 게시하고, 저장 전에 떠나면 경고한다.
 * blog가 있으면 블로그형(F-18): 카테고리(필수)·요약·대표 이미지와 소제목·인용 블록을 쓴다.
 */
export function BoardWriteForm({
  menuId,
  postId,
  initialTitle = "",
  initialContent = [],
  cancelHref,
  blog,
}: {
  menuId: string;
  /** 있으면 수정, 없으면 새 글 */
  postId?: string;
  initialTitle?: string;
  initialContent?: Block[];
  cancelHref: string;
  blog?: BlogFormOptions;
}) {
  const router = useRouter();
  const formId = useId();
  const fieldId = (name: string) => `${formId}-${name}`;
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState<Block[]>(initialContent);
  // 지금 목록에 없는 옛 카테고리라도 수정할 때는 그대로 보여 준다(저장 시 서버가 다시 검사).
  const [category, setCategory] = useState(blog?.initialCategory ?? "");
  const [summary, setSummary] = useState(blog?.initialSummary ?? "");
  const [coverImage, setCoverImage] = useState<string | null>(blog?.initialCoverImage ?? null);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<{ text: string; field?: Field } | null>(null);
  const [saving, startSaving] = useTransition();
  const coverInput = useRef<HTMLInputElement>(null);
  useUnsavedChangesWarning(dirty && !saving);

  const uploadFile = useCallback(
    async (file: File): Promise<string> => {
      setUploading((n) => n + 1);
      try {
        const ticket = await requestBoardUpload({
          menuId,
          fileName: file.name,
          type: file.type,
          size: file.size,
        });
        if (!ticket.ok) throw new Error(ticket.message);
        const { error: uploadError } = await createClient()
          .storage.from(POST_FILES_BUCKET)
          .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: ticket.contentType });
        if (uploadError) throw new Error("이미지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요.");
        const done = await confirmBoardUpload({ menuId, path: ticket.path, fileName: file.name });
        if (!done.ok) throw new Error(done.message);
        return done.url;
      } catch (e) {
        setError({ text: e instanceof Error ? e.message : "이미지를 올리지 못했습니다." });
        throw e;
      } finally {
        setUploading((n) => n - 1);
      }
    },
    [menuId],
  );

  async function pickCover(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setCoverImage(await uploadFile(file));
      setDirty(true);
    } catch {
      // uploadFile이 오류 문구를 이미 보여 준다
    } finally {
      if (coverInput.current) coverInput.current.value = "";
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError({ text: "제목을 입력해 주세요.", field: "title" });
      return;
    }
    if (blog && !category) {
      setError({ text: "카테고리를 골라 주세요.", field: "category" });
      return;
    }
    startSaving(async () => {
      const fields = blog ? { category, summary, coverImage: coverImage ?? "" } : {};
      const result = postId
        ? await updateBoardPost({ menuId, postId, title, content, ...fields })
        : await createBoardPost({ menuId, title, content, ...fields });
      if (!result.ok) {
        setError({ text: result.message, field: result.field });
        return;
      }
      setDirty(false);
      router.push(result.href);
      router.refresh();
    });
  }

  const errorId = fieldId("error");
  const invalid = (field: Field) =>
    error?.field === field ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};
  const categoryOptions =
    blog && category && !blog.categories.includes(category)
      ? [...blog.categories, category]
      : (blog?.categories ?? []);

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {blog && (
        <fieldset className="flex flex-col gap-2" {...invalid("category")}>
          <legend className="mb-1 text-sm font-medium">카테고리</legend>
          <div className="flex flex-wrap gap-2">
            {categoryOptions.map((name) => (
              <label
                key={name}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                  category === name
                    ? cn(categoryChipClass(name), "border-transparent")
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="category"
                  value={name}
                  checked={category === name}
                  onChange={() => {
                    setCategory(name);
                    setDirty(true);
                  }}
                  className="sr-only"
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={fieldId("title")}>제목</Label>
          <span className="text-xs text-muted-foreground tabular-nums" aria-hidden>
            {title.length}/{BOARD_TITLE_MAX}
          </span>
        </div>
        <Input
          id={fieldId("title")}
          value={title}
          maxLength={BOARD_TITLE_MAX}
          required
          autoFocus={!postId && !blog}
          {...invalid("title")}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
          className="h-10 text-base"
        />
      </div>

      {blog && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor={fieldId("summary")}>요약 (선택)</Label>
            <span className="text-xs text-muted-foreground tabular-nums" aria-hidden>
              {summary.length}/{BLOG_SUMMARY_MAX}
            </span>
          </div>
          <textarea
            id={fieldId("summary")}
            value={summary}
            maxLength={BLOG_SUMMARY_MAX}
            rows={2}
            placeholder="목록에 보이는 한두 문장. 비우면 본문 앞부분을 씁니다."
            {...invalid("summary")}
            onChange={(e) => {
              setSummary(e.target.value);
              setDirty(true);
            }}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </div>
      )}

      {blog && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium" id={fieldId("cover-label")}>
            대표 이미지 (선택)
          </span>
          <p className="text-xs text-muted-foreground">
            목록 썸네일과 글 맨 위에 보입니다. 비우면 본문의 첫 이미지를 씁니다. 가로로 긴
            이미지(16:10 정도)가 잘 어울립니다.
          </p>
          {coverImage ? (
            <div className="relative w-full max-w-sm overflow-hidden rounded-xl border">
              {/* 사이트 Storage에 올린 이미지만(서버가 확인) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverImage}
                alt="대표 이미지 미리 보기"
                className="aspect-[16/10] w-full object-cover"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="absolute top-2 right-2"
                onClick={() => {
                  setCoverImage(null);
                  setDirty(true);
                }}
              >
                <X aria-hidden />
                대표 이미지 빼기
              </Button>
            </div>
          ) : (
            <div>
              <input
                ref={coverInput}
                id={fieldId("cover")}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="sr-only"
                aria-labelledby={fieldId("cover-label")}
                onChange={(e) => void pickCover(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => coverInput.current?.click()}
                disabled={uploading > 0}
                {...invalid("coverImage")}
              >
                <ImagePlus aria-hidden />
                이미지 올리기
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium" id={fieldId("body")}>
          본문
        </span>
        <div
          role="group"
          aria-labelledby={fieldId("body")}
          className="rounded-lg border px-1 py-3 sm:px-2"
        >
          <BoardEditor
            initialContent={initialContent}
            uploadFile={uploadFile}
            variant={blog ? "blog" : "board"}
            onChange={(next) => {
              setContent(next);
              setDirty(true);
            }}
          />
        </div>
      </div>

      <p id={errorId} role="alert" className="text-sm text-destructive empty:hidden">
        {error?.text}
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {uploading > 0 && (
          <span role="status" className="mr-auto text-sm text-muted-foreground">
            이미지를 올리는 중…
          </span>
        )}
        <Button asChild variant="outline" size="lg">
          <Link href={cancelHref}>취소</Link>
        </Button>
        <Button type="submit" size="lg" disabled={saving || uploading > 0}>
          {saving ? "저장하는 중…" : postId ? "수정" : "게시"}
        </Button>
      </div>
    </form>
  );
}
