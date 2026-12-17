// 온라인 저지 레벨·경험치(SPEC 12, J5). 순수 함수 — 서버·브라우저 공용.
// 경험치 표는 DB 함수 judge_xp_for_difficulty와 같게 유지한다(첫 정답만 지급).
// 레벨 기준표는 site_settings의 judge_level_thresholds(관리자 설정)에서 읽고, 없거나 잘못되면 기본값을 쓴다.

export const JUDGE_LEVEL_SETTING_KEY = "judge_level_thresholds";

export const XP_BY_DIFFICULTY = { 1: 10, 2: 20, 3: 40, 4: 70, 5: 100 } as const;

export function xpForDifficulty(difficulty: number): number {
  return XP_BY_DIFFICULTY[difficulty as keyof typeof XP_BY_DIFFICULTY] ?? 10;
}

/** 기본 기준표: Lv.1~10. 마이그레이션 p10_judge_level의 초기 설정값과 같다. */
export const DEFAULT_LEVEL_THRESHOLDS: readonly number[] = [
  0, 30, 80, 160, 300, 500, 800, 1200, 1800, 2600,
];

export const LEVELS_MAX = 50;
const XP_MAX = 10_000_000;

/** 기준표가 올바른지: 2~50개, 첫 값 0, 정수, 계속 커짐. 문제가 있으면 이유, 없으면 null */
export function thresholdsError(value: unknown): string | null {
  if (!Array.isArray(value)) return "숫자 목록이어야 합니다.";
  if (value.length < 2 || value.length > LEVELS_MAX) {
    return `레벨은 2~${LEVELS_MAX}단계로 정해 주세요.`;
  }
  if (!value.every((v) => Number.isInteger(v) && v >= 0 && v <= XP_MAX)) {
    return "경험치는 0 이상의 정수로 넣어 주세요.";
  }
  if (value[0] !== 0) return "첫 값(Lv.1)은 0이어야 합니다.";
  for (let i = 1; i < value.length; i++) {
    if (value[i] <= value[i - 1]) return "경험치는 레벨이 오를수록 커져야 합니다.";
  }
  return null;
}

/** 설정 값 → 기준표. 잘못된 값이면 기본값 */
export function parseThresholds(value: unknown): number[] {
  return thresholdsError(value) === null ? [...(value as number[])] : [...DEFAULT_LEVEL_THRESHOLDS];
}

/** 관리자 입력 "0, 30, 80" → [0, 30, 80]. 숫자가 아닌 칸이 있으면 null */
export function parseThresholdsInput(text: string): number[] | null {
  const parts = text
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0 || !parts.every((p) => /^\d+$/.test(p))) return null;
  return parts.map(Number);
}

export type LevelInfo = {
  level: number;
  xp: number;
  /** 이번 레벨 시작 경험치 */
  currentMin: number;
  /** 다음 레벨 경험치. 최고 레벨이면 null */
  nextMin: number | null;
  /** 다음 레벨까지 진행률 0~1(최고 레벨이면 1) */
  progress: number;
  isMax: boolean;
};

export function levelForXp(xp: number, thresholds: readonly number[]): LevelInfo {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let index = 0;
  for (let i = 0; i < thresholds.length; i++) {
    if (safeXp >= thresholds[i]) index = i;
    else break;
  }
  const currentMin = thresholds[index];
  const nextMin = index + 1 < thresholds.length ? thresholds[index + 1] : null;
  return {
    level: index + 1,
    xp: safeXp,
    currentMin,
    nextMin,
    progress: nextMin === null ? 1 : (safeXp - currentMin) / (nextMin - currentMin),
    isMax: nextMin === null,
  };
}
