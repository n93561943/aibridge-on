/** 온라인 저지 공용 상수·순수 함수(SPEC 12장). 클라이언트·서버·채점 워커가 함께 쓴다. */

export const PROBLEMS_PAGE_SIZE = 50;

export const DIFFICULTIES = [1, 2, 3, 4, 5] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const difficultyLabels: Record<Difficulty, string> = {
  1: "입문",
  2: "기초",
  3: "보통",
  4: "어려움",
  5: "도전",
};

/** DB의 difficulty(smallint)를 타입으로 좁힌다. 범위 밖 값은 1(입문)로 본다. */
export function toDifficulty(value: number): Difficulty {
  return (DIFFICULTIES as readonly number[]).includes(value) ? (value as Difficulty) : 1;
}

/** 주소의 문제 번호. 양의 정수(최대 15자리)만 받고 나머지는 null. */
export function parseProblemId(value: string): number | null {
  if (!/^[1-9][0-9]{0,14}$/.test(value)) return null;
  return Number(value);
}

/** 주소의 page 값. 없거나 잘못되면 1. */
export function parsePage(value: string | undefined): number {
  const n = value && /^[1-9][0-9]{0,5}$/.test(value) ? Number(value) : 1;
  return n;
}

/** 시간 제한 표시: 1000 → "1초", 1500 → "1.5초" */
export function formatTimeLimit(ms: number): string {
  return `${Number((ms / 1000).toFixed(2))}초`;
}

/** 메모리 제한 표시: 131072 → "128MB" */
export function formatMemoryLimit(kb: number): string {
  return `${Number((kb / 1024).toFixed(1))}MB`;
}
