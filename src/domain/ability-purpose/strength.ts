import type { AbilityPurpose } from "./model";

export const STRENGTH_METRICS = {
  stun: { label: "单次眩晕", unit: "秒", input: "stun" },
  stunCooldown: { label: "眩晕时长 / 冷却", unit: "%", input: "stun" },
  stunMana: { label: "每 100 魔法的眩晕", unit: "秒", input: "stun" },
  root: { label: "单次缠绕", unit: "秒", input: "root" },
  silence: { label: "单次沉默", unit: "秒", input: "silence" },
  heal: { label: "单次友军治疗", unit: "生命值", input: "heal" },
  damage: { label: "单次技能伤害", unit: "伤害", input: "damage" },
  structure: { label: "单次建筑伤害", unit: "伤害", input: "structure" },
} as const;

export type StrengthMetric = keyof typeof STRENGTH_METRICS;
export type StrengthLevel = 1 | 2 | 3 | 4 | "max";
export const METRIC_KEYS = Object.keys(STRENGTH_METRICS) as StrengthMetric[];
type Sample = (typeof STRENGTH_METRICS)[StrengthMetric]["input"];
export const METRIC_TAGS = {
  damage: "hit",
  stun: "stun",
  root: "root",
  silence: "silence",
  heal: "heal",
  structure: "hit",
} as const;

export function metricTarget(metric: StrengthMetric) {
  return metric === "structure"
    ? "structure"
    : metric === "heal"
      ? "ally"
      : "hero";
}

/** Each array holds raw values in level order. A scalar in KV is expanded at review. */
export interface StrengthInput {
  field: string;
  values: readonly number[];
  hit: string;
  cooldown?: readonly number[];
  mana?: readonly number[];
  buildingPct?: number;
  buildingField?: string;
  buildingEvidence?: string;
}

export type StrengthInputs = Partial<Record<Sample, StrengthInput>>;
export interface StrengthScore {
  level: number;
  value: number;
  hit: string;
  base: number;
  divisor?: number;
  buildingPct?: number;
}
export interface StrengthRank extends StrengthScore {
  metric: StrengthMetric;
  rank: number;
}

export const STRENGTH_EXCLUSIONS = {
  effect: "没有对应的基础效果标签",
  sample: "缺少可比的单次效果或数值依据",
  level: "技能没有所选等级",
  divisor: "冷却或魔耗缺失或为零",
} as const;

function evaluateSample(
  purpose: AbilityPurpose | undefined,
  metric: StrengthMetric,
  level: StrengthLevel,
): StrengthScore | keyof typeof STRENGTH_EXCLUSIONS {
  const sample = STRENGTH_METRICS[metric].input;
  if (
    purpose?.status !== "active" ||
    purpose.requires?.length ||
    !purpose.tags.includes(METRIC_TAGS[sample]) ||
    (sample === "structure" && !purpose.buildings?.includes("direct"))
  )
    return "effect";
  const input = purpose.strength?.[sample];
  if (!input?.values.length) return "sample";
  const index = level === "max" ? input.values.length - 1 : level - 1;
  if (index >= input.values.length) return "level";
  const base = input.values[index];
  if (!Number.isFinite(base)) return "sample";
  const score = { base, hit: input.hit, level: index + 1 };
  if (metric === "structure") {
    const pct = input.buildingPct;
    if (pct == null || !Number.isFinite(pct)) return "sample";
    return { ...score, value: (base * pct) / 100, buildingPct: pct };
  }
  if (metric === "stunCooldown" || metric === "stunMana") {
    const divisor = (metric === "stunCooldown" ? input.cooldown : input.mana)?.[
      index
    ];
    if (divisor == null || !Number.isFinite(divisor) || divisor <= 0)
      return "divisor";
    return { ...score, value: (base * 100) / divisor, divisor };
  }
  return { ...score, value: base };
}

export function strengthScore(
  purpose: AbilityPurpose | undefined,
  metric: StrengthMetric,
  level: StrengthLevel,
) {
  const result = evaluateSample(purpose, metric, level);
  return typeof result === "string" ? null : result;
}

/** Partition the whole cohort before paging. Even an empty ranking retains exclusion counts. */
export function rankStrength(
  candidates: Iterable<readonly [string, AbilityPurpose | undefined]>,
  metric: StrengthMetric,
  level: StrengthLevel,
) {
  const scores: Array<[string, StrengthScore]> = [];
  const groupCounts = { ranked: 0, effect: 0, sample: 0, level: 0, divisor: 0 };
  for (const [id, purpose] of candidates) {
    const score = evaluateSample(purpose, metric, level);
    if (typeof score === "string") groupCounts[score]++;
    else scores.push([id, score]);
  }
  scores.sort(
    ([a, x], [b, y]) => y.value - x.value || (a < b ? -1 : a > b ? 1 : 0),
  );
  const ranked = new Map<string, StrengthRank>();
  let rank = 0;
  scores.forEach(([id, score], index) => {
    if (score.value !== scores[index - 1]?.[1].value) rank = index + 1;
    ranked.set(id, { ...score, metric, rank });
  });
  groupCounts.ranked = ranked.size;
  return { ranks: ranked, groupCounts };
}
