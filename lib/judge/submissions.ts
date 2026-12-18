import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  SUBMISSIONS_PAGE_SIZE,
  isWorkerOnline,
  toSubmissionStatus,
  type SubmissionStatus,
} from "./status";

/*
 * 제출 조회는 사용자 세션으로 한다(service role 안 씀).
 * - 원본 표(judge_submissions): RLS로 본인·관리자만 → 소스 코드·오류 메시지 포함
 * - 공개 뷰(judge_submissions_public): 누구나 → 결과만(소스·오류 메시지·작성자 id 없음)
 */

export type SubmissionRow = {
  id: string;
  problemId: number;
  problemTitle: string;
  nickname: string | null;
  status: SubmissionStatus;
  timeMs: number | null;
  memoryKb: number | null;
  codeBytes: number;
  createdAt: string;
  isMine: boolean;
  /** 대회 제출이면 대회 번호 */
  contestId: number | null;
  /** 문제로 가는 링크(대회 제출이면 대회 문제 화면) */
  problemHref: string;
  /** 대회 제출이면 "대회 문제 라벨"(예: B) */
  contestLabel: string | null;
};

export type SubmissionDetail = SubmissionRow & {
  judgedAt: string | null;
  /** 본인·관리자만. 남의 제출이면 null */
  sourceCode: string | null;
  /** 본인·관리자만 */
  errorMessage: string | null;
  canViewSource: boolean;
};

export type WorkerStatus = { online: boolean; lastSeenAt: string | null };

/** 채점 서버 상태(하트비트). 60초 넘게 끊기면 offline */
export async function getWorkerStatus(): Promise<WorkerStatus> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("judge_worker_heartbeat")
    .select("last_seen_at")
    .eq("id", 1)
    .maybeSingle();
  const lastSeenAt = data?.last_seen_at ?? null;
  return { online: isWorkerOnline(lastSeenAt), lastSeenAt };
}

/**
 * 대회 제출의 문제 링크: (대회, 문제) → 라벨. 볼 수 없는 대회면(RLS) 대회 화면으로.
 * 일반 제출은 일반 문제 화면으로.
 */
async function resolveProblemLinks(
  items: { contestId: number | null; problemId: number }[],
): Promise<Map<string, { href: string; label: string | null }>> {
  const result = new Map<string, { href: string; label: string | null }>();
  const contestIds = [...new Set(items.flatMap((i) => (i.contestId ? [i.contestId] : [])))];
  let labels: { contest_id: number; problem_id: number; label: string }[] = [];
  if (contestIds.length) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("judge_contest_problems")
      .select("contest_id, problem_id, label")
      .in("contest_id", contestIds);
    labels = data ?? [];
  }
  for (const { contestId, problemId } of items) {
    const key = `${contestId ?? ""}:${problemId}`;
    if (!contestId) {
      result.set(key, { href: `/judge/problems/${problemId}`, label: null });
      continue;
    }
    const found = labels.find((l) => l.contest_id === contestId && l.problem_id === problemId);
    result.set(key, {
      href: found
        ? `/judge/contests/${contestId}/problems/${found.label}`
        : `/judge/contests/${contestId}`,
      label: found?.label ?? null,
    });
  }
  return result;
}

function linkFor(
  links: Map<string, { href: string; label: string | null }>,
  contestId: number | null,
  problemId: number,
) {
  const link = links.get(`${contestId ?? ""}:${problemId}`)!;
  return { contestId, problemHref: link.href, contestLabel: link.label };
}

type ListFilter = { page: number; problemId?: number | null; mine?: boolean };

/** 제출 현황(최신순). 다음 쪽이 있는지는 한 건 더 읽어서 안다. */
export async function listSubmissions({
  page,
  problemId,
  mine,
}: ListFilter): Promise<{ rows: SubmissionRow[]; hasMore: boolean }> {
  const supabase = await createClient();
  const from = (page - 1) * SUBMISSIONS_PAGE_SIZE;
  let query = supabase
    .from("judge_submissions_public")
    .select(
      "id, problem_id, problem_title, nickname, status, time_ms, memory_kb, code_bytes, created_at, is_mine, contest_id",
    );
  if (problemId) query = query.eq("problem_id", problemId);
  if (mine) query = query.eq("is_mine", true);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + SUBMISSIONS_PAGE_SIZE);
  if (error) throw new Error(`제출 현황을 불러오지 못했습니다: ${error.message}`);

  const links = await resolveProblemLinks(
    (data ?? []).map((r) => ({ contestId: r.contest_id, problemId: r.problem_id! })),
  );
  const rows = (data ?? []).map((r) => ({
    id: r.id!,
    problemId: r.problem_id!,
    problemTitle: r.problem_title ?? "",
    nickname: r.nickname,
    status: toSubmissionStatus(r.status),
    timeMs: r.time_ms,
    memoryKb: r.memory_kb,
    codeBytes: r.code_bytes ?? 0,
    createdAt: r.created_at!,
    isMine: r.is_mine === true,
    ...linkFor(links, r.contest_id, r.problem_id!),
  }));
  return {
    rows: rows.slice(0, SUBMISSIONS_PAGE_SIZE),
    hasMore: rows.length > SUBMISSIONS_PAGE_SIZE,
  };
}

/**
 * 제출 1건. 본인·관리자는 원본 표에서 소스 코드까지, 그 밖의 사람은 공개 뷰에서 결과만.
 * 둘 다 없으면(비공개 문제·대회 제출·없는 id) null → 404.
 */
export async function getSubmission(id: string): Promise<SubmissionDetail | null> {
  const supabase = await createClient();

  const [{ data: own }, { data: pub }] = await Promise.all([
    supabase
      .from("judge_submissions")
      .select(
        "id, user_id, problem_id, contest_id, status, time_ms, memory_kb, source_code, error_message, created_at, judged_at",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("judge_submissions_public")
      .select(
        "id, problem_id, problem_title, nickname, status, time_ms, memory_kb, code_bytes, created_at, judged_at, is_mine, contest_id",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);

  if (own) {
    // 비공개 문제(관리자·대회)는 공개 뷰에 없으므로 제목을 따로 읽는다(RLS 적용).
    let problemTitle = pub?.problem_title ?? null;
    if (problemTitle === null) {
      const { data: problem } = await supabase
        .from("judge_problems")
        .select("title")
        .eq("id", own.problem_id)
        .maybeSingle();
      problemTitle = problem?.title ?? "";
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const links = await resolveProblemLinks([
      { contestId: own.contest_id, problemId: own.problem_id },
    ]);
    return {
      id: own.id,
      problemId: own.problem_id,
      problemTitle,
      nickname: pub?.nickname ?? null,
      status: toSubmissionStatus(own.status),
      timeMs: own.time_ms,
      memoryKb: own.memory_kb,
      codeBytes: new TextEncoder().encode(own.source_code).length,
      createdAt: own.created_at,
      judgedAt: own.judged_at,
      isMine: own.user_id === user?.id,
      ...linkFor(links, own.contest_id, own.problem_id),
      sourceCode: own.source_code,
      errorMessage: own.error_message,
      canViewSource: true,
    };
  }

  if (pub) {
    const links = await resolveProblemLinks([
      { contestId: pub.contest_id, problemId: pub.problem_id! },
    ]);
    return {
      id: pub.id!,
      problemId: pub.problem_id!,
      problemTitle: pub.problem_title ?? "",
      nickname: pub.nickname,
      status: toSubmissionStatus(pub.status),
      timeMs: pub.time_ms,
      memoryKb: pub.memory_kb,
      codeBytes: pub.code_bytes ?? 0,
      createdAt: pub.created_at!,
      judgedAt: pub.judged_at,
      isMine: pub.is_mine === true,
      ...linkFor(links, pub.contest_id, pub.problem_id!),
      sourceCode: null,
      errorMessage: null,
      canViewSource: false,
    };
  }

  return null;
}
