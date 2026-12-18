/** 온라인 저지 문제 번호: 영문·숫자·하이픈, 최대 20자 */
export const JUDGE_PROBLEM_ID = /^[A-Za-z0-9-]{1,20}$/;

export const ONLINE_JUDGE_SETTING_KEY = "online_judge_problem_url";

/** 설정이 비었을 때 쓰는 사이트 안 온라인 저지 주소(D12, F-17) */
export const DEFAULT_JUDGE_URL_TEMPLATE = "/judge/problems/{id}";

/** 사이트 안 주소 형식인지("/"로 시작, "//"는 아님) */
export function isInternalJudgeTemplate(template: string): boolean {
  return template.startsWith("/") && !template.startsWith("//");
}

export type JudgeLink = { href: string; internal: boolean };

/**
 * 문제 주소 만들기. 설정이 비면 사이트 안 문제(/judge/problems/{id})로 연결한다.
 * - 사이트 안 형식("/…{id}…"): 문제 번호가 숫자일 때만(사이트 문제 번호는 숫자). 같은 탭으로 연다.
 * - 바깥 형식("https://…/{id}"): http(s)만. 새 탭으로 연다.
 * 만들 수 없으면 null(버튼 "준비 중"). 도메인은 코드에 쓰지 않는다.
 */
export function resolveJudgeLink(
  template: string | null | undefined,
  problemId: string,
): JudgeLink | null {
  const t = template?.trim() || DEFAULT_JUDGE_URL_TEMPLATE;
  if (!t.includes("{id}") || !JUDGE_PROBLEM_ID.test(problemId)) return null;
  const filled = t.split("{id}").join(encodeURIComponent(problemId));
  if (isInternalJudgeTemplate(t)) {
    if (!/^\d+$/.test(problemId)) return null;
    // 경로 조작(../, 역슬래시 등)을 막기 위해 정규화한 경로가 같은지 본다
    try {
      const url = new URL(filled, "http://internal.invalid");
      if (url.origin !== "http://internal.invalid") return null;
      return { href: `${url.pathname}${url.search}${url.hash}`, internal: true };
    } catch {
      return null;
    }
  }
  try {
    const parsed = new URL(filled);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? { href: parsed.toString(), internal: false }
      : null;
  } catch {
    return null;
  }
}

/** 예전 호출용: 주소 문자열만 */
export function buildJudgeUrl(
  template: string | null | undefined,
  problemId: string,
): string | null {
  return resolveJudgeLink(template, problemId)?.href ?? null;
}

/** 사이트 안 문제 번호(해결 표시·제목 조회용). 사이트 안 형식이 아니거나 숫자가 아니면 null */
export function internalJudgeProblemId(
  template: string | null | undefined,
  problemId: string,
): number | null {
  const link = resolveJudgeLink(template, problemId);
  if (!link?.internal || !/^\d{1,15}$/.test(problemId)) return null;
  return Number(problemId);
}
