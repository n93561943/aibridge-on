import { describe, expect, it } from "vitest";

import { buildScoreboard, cellDescription, cellText, type ScoreboardInputRow } from "./scoreboard";

const START = "2026-12-18T01:00:00.000Z";

/** 대회 시작 후 m분 s초 */
function at(m: number, s = 0) {
  return new Date(new Date(START).getTime() + (m * 60 + s) * 1000).toISOString();
}

function sub(
  user: string,
  label: string,
  status: string,
  minute: number,
  sec = 0,
): ScoreboardInputRow {
  return {
    userKey: user,
    nickname: user,
    isMine: false,
    label,
    status,
    submittedAt: at(minute, sec),
  };
}

describe("buildScoreboard (ICPC)", () => {
  it("해결 수 → 페널티 순으로 정렬하고, 페널티 = 해결 분 + 오답 × 20", () => {
    const rows = [
      // 가: A 10분 해결(오답 1) → 30, B 50분 해결 → 50 ⇒ 2문제 80
      sub("가", "A", "WRONG_ANSWER", 5),
      sub("가", "A", "ACCEPTED", 10, 59),
      sub("가", "B", "ACCEPTED", 50),
      // 나: A 20분, B 30분 ⇒ 2문제 50 → 1등
      sub("나", "A", "ACCEPTED", 20),
      sub("나", "B", "ACCEPTED", 30),
      // 다: A만 1분 ⇒ 1문제
      sub("다", "A", "ACCEPTED", 1),
    ];
    const board = buildScoreboard(rows, ["A", "B"], START);
    expect(board.map((r) => [r.rank, r.nickname, r.solved, r.penalty])).toEqual([
      [1, "나", 2, 50],
      [2, "가", 2, 80],
      [3, "다", 1, 1],
    ]);
    expect(board[1].cells.A).toEqual({ solved: true, wrong: 1, pending: 0, solvedMinute: 10 });
  });

  it("해결 후 제출은 무시한다(오답·재정답 모두)", () => {
    const board = buildScoreboard(
      [
        sub("가", "A", "ACCEPTED", 3),
        sub("가", "A", "WRONG_ANSWER", 4),
        sub("가", "A", "ACCEPTED", 9),
      ],
      ["A"],
      START,
    );
    expect(board[0]).toMatchObject({ solved: 1, penalty: 3 });
    expect(board[0].cells.A.wrong).toBe(0);
  });

  it("COMPILE_ERROR·SYSTEM_ERROR는 오답에서 빼고, TLE·MLE·RE는 오답으로 센다", () => {
    const board = buildScoreboard(
      [
        sub("가", "A", "COMPILE_ERROR", 1),
        sub("가", "A", "SYSTEM_ERROR", 2),
        sub("가", "A", "TIME_LIMIT_EXCEEDED", 3),
        sub("가", "A", "MEMORY_LIMIT_EXCEEDED", 4),
        sub("가", "A", "RUNTIME_ERROR", 5),
        sub("가", "A", "ACCEPTED", 6),
      ],
      ["A"],
      START,
    );
    expect(board[0].cells.A.wrong).toBe(3);
    expect(board[0].penalty).toBe(6 + 3 * 20);
  });

  it("채점 중 제출은 ?로 표시하고 해결 수·페널티에 넣지 않는다", () => {
    const board = buildScoreboard(
      [
        sub("가", "A", "WRONG_ANSWER", 1),
        sub("가", "A", "PENDING", 2),
        sub("가", "B", "JUDGING", 3),
      ],
      ["A", "B"],
      START,
    );
    expect(board[0]).toMatchObject({ solved: 0, penalty: 0 });
    expect(cellText(board[0].cells.A)).toBe("-1 ?");
    expect(cellText(board[0].cells.B)).toBe("?");
    expect(cellDescription(board[0].cells.A)).toBe("오답 1번, 채점 중 1건");
  });

  it("해결 수·페널티가 같으면 같은 순위, 다음 순위는 건너뛴다", () => {
    const board = buildScoreboard(
      [
        sub("가", "A", "ACCEPTED", 10),
        sub("나", "A", "ACCEPTED", 10),
        sub("다", "A", "ACCEPTED", 11),
      ],
      ["A"],
      START,
    );
    expect(board.map((r) => r.rank)).toEqual([1, 1, 3]);
  });

  it("제출이 없는 참가자도 0문제로 들어가고, 대회 밖 라벨은 무시한다", () => {
    const board = buildScoreboard(
      [
        {
          userKey: "k1",
          nickname: "참가자",
          isMine: true,
          label: null,
          status: null,
          submittedAt: null,
        },
        sub("가", "Z", "ACCEPTED", 1),
      ],
      ["A"],
      START,
    );
    expect(board.map((r) => [r.nickname, r.solved, r.isMine])).toEqual([
      ["가", 0, false],
      ["참가자", 0, true],
    ]);
    expect(cellText(board[1].cells.A)).toBe("");
  });

  it("셀 표시 문자열", () => {
    expect(cellText({ solved: true, wrong: 0, pending: 0, solvedMinute: 5 })).toBe("+");
    expect(cellText({ solved: true, wrong: 2, pending: 0, solvedMinute: 5 })).toBe("+2");
    expect(cellText({ solved: false, wrong: 2, pending: 0, solvedMinute: null })).toBe("-2");
    expect(cellDescription({ solved: true, wrong: 2, pending: 0, solvedMinute: 5 })).toBe(
      "해결(5분, 오답 2번)",
    );
  });
});
