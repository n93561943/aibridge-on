// ICPC 방식 스코어보드 계산(SPEC F-16). 순수 함수 — DB 함수 judge_contest_scoreboard의 원자료를 받는다.
//
// 규칙
// - 문제별: 처음 ACCEPTED까지의 제출만 센다(해결 후 제출은 무시).
// - 오답 = 해결 전의 WA·TLE·MLE·RE. COMPILE_ERROR·SYSTEM_ERROR는 오답에서 뺀다(채점 쪽 사정이거나 실행 전 오류).
// - 채점 중(PENDING·JUDGING) 제출은 "?"로 보여 주고, 해결 전이면 결과를 모르는 시도로 따로 센다.
// - 페널티 = Σ(해결한 문제의 해결 분 + 그 문제 오답 × 20분). 해결 분은 대회 시작부터 내림한 분.
// - 순위: 해결 수 내림차순 → 페널티 오름차순. 둘 다 같으면 같은 순위(표시 순서는 닉네임).

export const PENALTY_PER_WRONG_MINUTES = 20;

const WRONG_STATUSES = new Set([
  "WRONG_ANSWER",
  "TIME_LIMIT_EXCEEDED",
  "MEMORY_LIMIT_EXCEEDED",
  "RUNTIME_ERROR",
]);
const PENDING_STATUSES = new Set(["PENDING", "JUDGING"]);

export type ScoreboardInputRow = {
  userKey: string;
  nickname: string;
  isMine: boolean;
  /** 제출이 없는 참가자 행이면 null */
  label: string | null;
  status: string | null;
  submittedAt: string | Date | null;
};

export type ScoreboardCell = {
  solved: boolean;
  /** 해결 전 오답 수(CE·SE 제외) */
  wrong: number;
  /** 해결 전 채점 중인 제출 수 */
  pending: number;
  /** 해결한 시각(대회 시작부터 분) */
  solvedMinute: number | null;
};

export type ScoreboardRow = {
  rank: number;
  userKey: string;
  nickname: string;
  isMine: boolean;
  solved: number;
  penalty: number;
  cells: Record<string, ScoreboardCell>;
};

function emptyCell(): ScoreboardCell {
  return { solved: false, wrong: 0, pending: 0, solvedMinute: null };
}

export function buildScoreboard(
  rows: ScoreboardInputRow[],
  labels: string[],
  startAt: string | Date,
): ScoreboardRow[] {
  const start = new Date(startAt).getTime();
  const labelSet = new Set(labels);
  const users = new Map<
    string,
    { nickname: string; isMine: boolean; subs: ScoreboardInputRow[] }
  >();

  for (const row of rows) {
    const user = users.get(row.userKey) ?? { nickname: row.nickname, isMine: row.isMine, subs: [] };
    user.isMine ||= row.isMine;
    if (row.label && labelSet.has(row.label) && row.status && row.submittedAt) user.subs.push(row);
    users.set(row.userKey, user);
  }

  const result: Omit<ScoreboardRow, "rank">[] = [];
  for (const [userKey, user] of users) {
    const cells: Record<string, ScoreboardCell> = Object.fromEntries(
      labels.map((l) => [l, emptyCell()]),
    );
    // 제출 시각 순으로 훑는다(같은 시각이면 들어온 순서 유지)
    const subs = [...user.subs].sort(
      (a, b) => new Date(a.submittedAt!).getTime() - new Date(b.submittedAt!).getTime(),
    );
    for (const sub of subs) {
      const cell = cells[sub.label!];
      if (cell.solved) continue; // 해결 후 제출은 무시
      if (sub.status === "ACCEPTED") {
        cell.solved = true;
        cell.solvedMinute = Math.max(
          0,
          Math.floor((new Date(sub.submittedAt!).getTime() - start) / 60_000),
        );
      } else if (WRONG_STATUSES.has(sub.status!)) {
        cell.wrong += 1;
      } else if (PENDING_STATUSES.has(sub.status!)) {
        cell.pending += 1;
      }
    }
    let solved = 0;
    let penalty = 0;
    for (const cell of Object.values(cells)) {
      if (!cell.solved) continue;
      solved += 1;
      penalty += cell.solvedMinute! + cell.wrong * PENALTY_PER_WRONG_MINUTES;
    }
    result.push({ userKey, nickname: user.nickname, isMine: user.isMine, solved, penalty, cells });
  }

  result.sort(
    (a, b) =>
      b.solved - a.solved ||
      a.penalty - b.penalty ||
      a.nickname.localeCompare(b.nickname, "ko") ||
      a.userKey.localeCompare(b.userKey),
  );

  const ranked: ScoreboardRow[] = [];
  result.forEach((row, i) => {
    const prev = ranked[i - 1];
    const rank =
      prev && prev.solved === row.solved && prev.penalty === row.penalty ? prev.rank : i + 1;
    ranked.push({ ...row, rank });
  });
  return ranked;
}

/** 셀 표시 문자열: 해결 "+"(오답 n이면 "+n"), 채점 중 "?", 오답만 "-n", 없으면 "" */
export function cellText(cell: ScoreboardCell): string {
  if (cell.solved) return cell.wrong > 0 ? `+${cell.wrong}` : "+";
  if (cell.pending > 0) return cell.wrong > 0 ? `-${cell.wrong} ?` : "?";
  if (cell.wrong > 0) return `-${cell.wrong}`;
  return "";
}

/** 화면 읽기용 셀 설명 */
export function cellDescription(cell: ScoreboardCell): string {
  if (cell.solved) {
    return `해결(${cell.solvedMinute}분${cell.wrong > 0 ? `, 오답 ${cell.wrong}번` : ""})`;
  }
  const parts: string[] = [];
  if (cell.wrong > 0) parts.push(`오답 ${cell.wrong}번`);
  if (cell.pending > 0) parts.push(`채점 중 ${cell.pending}건`);
  return parts.length ? parts.join(", ") : "제출 없음";
}
