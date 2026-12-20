import { B } from "./benchmark";

/** Fixed 7.42a reference points. Filters never change these scales. */

export const OUTPUT_SCALE = {
  cooldown: 12,
  mana: 115,
  radius: 400,
  width: 200,
  cooldownWeight: 0.4,
  manaWeight: 0.2,
  coverageWeight: 0.6,
  movementPenalty: 0.35,
  channelPenalty: 0.2,
  channelSeconds: 2,
  minimumEase: 0.45,
} as const;

// Heuristics for delivering the reviewed effect. These are not win rates,
// measured hit probabilities, or the chance to proc (already in damage).
export const AIM = {
  locked: ["锁定目标", 1],
  attack: ["随攻击命中", 0.95],
  nearby: ["近身施放", 0.9],
  melee: ["近身锁定", 0.9],
  align: ["需借其他单位命中", 0.65],
  kill: ["需要击杀并命中", 0.6],
  point: ["预判落点", 0.95],
  line: ["方向瞄准", 0.9],
  intercept: ["可能被拦截", 0.82],
  stay: ["需要持续命中", 0.82],
  trigger: ["需要触发条件", 0.8],
  trap: ["需要敌人进入", 0.75],
} as const;
export const FOOTPRINT = {
  single: "单体伤害",
  shared: "多人分摊",
  circle: "伤害半径",
  line: "路径宽度参数",
  chain: "弹跳范围",
  global: "全图多目标",
  limited: "额外目标",
} as const;
export const RECOVERY = {
  cast: "技能冷却",
  charge: "充能恢复",
  trigger: "触发间隔",
  attack: "攻击间隔",
  linked: "前置技能冷却",
  continuous: "持续可用",
} as const;
export const COST = {
  cast: "施放耗蓝",
  sequence: "多次攻击耗蓝",
  upkeep: "含持续耗蓝",
  percent: "按魔法比例",
  linked: "计入关联耗蓝",
  passive: "被动效果",
} as const;

export type Aim = keyof typeof AIM;
export type Footprint = keyof typeof FOOTPRINT;
export type OutputInputs = {
  interval: number;
  recovery: keyof typeof RECOVERY;
  mana: number;
  cost: keyof typeof COST;
  usesHealth?: true;
  manaFormula?: string;
  aim: Aim;
  shape: Footprint;
  /** Reviewed damage size, or the aiming tolerance of a single shot. */
  size?: number;
  /** Cap for extra targets and partial splashes, in [0,1]. */
  share: number;
  /** Seconds during which a target can change course before an aimed hit. */
  predict: number;
  /** Time the caster needs to charge or channel. */
  hold: number;
};

export function costFactor(value: number, reference: number, weight: number) {
  return 1 + weight * ((reference - value) / (reference + value));
}

// Coverage belongs to the effect that reaches additional targets. A larger
// shared pool never duplicates the effect.
export function coverageFactor(
  shape: Footprint,
  size: number,
  share: number,
  weight: number,
) {
  const s = OUTPUT_SCALE;
  const spread =
    shape === "single" || shape === "shared"
      ? 0
      : shape === "global" || shape === "limited"
        ? 1
        : shape === "line"
          ? size / (size + s.width)
          : size ** 2 / (size ** 2 + s.radius ** 2);
  return 1 + weight * spread * share;
}

export function deliveryFactors(
  input: Pick<
    OutputInputs,
    "shape" | "size" | "share" | "aim" | "predict" | "hold"
  >,
) {
  const { shape, size = 0, share, aim, predict, hold } = input;
  const s = OUTPUT_SCALE;
  const drift = B.speed * predict;
  const movement = drift > 0 ? drift / (drift + size) : 0;
  return {
    coverage: coverageFactor(shape, size, share, s.coverageWeight),
    ease: Math.max(
      s.minimumEase,
      AIM[aim][1] -
        s.movementPenalty * movement -
        s.channelPenalty * (hold / (hold + s.channelSeconds)),
    ),
  };
}

export function outputFactors(input: OutputInputs) {
  const s = OUTPUT_SCALE;
  const manaFactor = costFactor(input.mana, s.mana, s.manaWeight);
  return {
    cooldown: costFactor(input.interval, s.cooldown, s.cooldownWeight),
    // Health expenditure is a real tradeoff. Do not invent a mana exchange rate.
    mana: input.usesHealth ? Math.min(1, manaFactor) : manaFactor,
    ...deliveryFactors(input),
  };
}

/** Dimensionless comparison index. No raw total, damage duration or
 * cooldown divisor here. Percentiles are taken after all four corrections. */
export function adjustedOutput(effectiveDps: number, input: OutputInputs) {
  const f = outputFactors(input);
  const value = effectiveDps * f.cooldown * f.mana * f.coverage * f.ease;
  return Number(value.toFixed(10));
}
