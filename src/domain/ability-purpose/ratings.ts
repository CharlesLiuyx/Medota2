import type { ScenarioInfo } from "./benchmark";
import { IMPACT_AXES, type Impact } from "./impact";
import type { OutputInputs } from "./output";
import type { PurposeRole } from "./taxonomy";

// Each axis has a single interpretation and unit. Percentiles are computed
// within one axis, release and level policy before any catalog filtering.
export const RATING_AXES = {
  ...IMPACT_AXES,
  adjustedOutput: ["折算输出", ""],
  stun: ["眩晕时间", "s"],
  root: ["缠绕时间", "s"],
  silence: ["沉默时间", "s"],
  lock: ["其他限制时长", "s"],
  blockTime: ["封路时长", "s"],
  push: ["强制位移距离", ""],
  slow: ["移动减速", "%"],
  slowTime: ["减速持续时间", "s"],
  armorLoss: ["护甲降低", ""],
  attackLoss: ["攻击力降低", "%"],
  attackSlow: ["攻击速度降低", ""],
  weakenTime: ["削弱持续时间", "s"],
  magicLoss: ["魔法抗性降低", "%"],
  amplify: ["伤害加深", "%"],
  heal: ["单次治疗量", ""],
  healPct: ["生命回复比例", "%"],
  regenPct: ["每秒生命回复比例", "%"],
  regen: ["每秒生命回复", ""],
  leech: ["吸血比例", "%"],
  healAmp: ["治疗增强", "%"],
  shield: ["护盾吸收量", ""],
  block: ["伤害格挡", ""],
  health: ["额外生命值", ""],
  armor: ["护甲加成", ""],
  resistance: ["魔法抗性", "%"],
  status: ["状态抗性", "%"],
  slowResistance: ["减速抗性", "%"],
  evasion: ["闪避", "%"],
  reduction: ["伤害减免", "%"],
  saveTime: ["保护时长", "s"],
  barrierTime: ["护盾持续时间", "s"],
  distance: ["位移距离", ""],
  warp: ["传送准备时间", "s"],
  hasteTime: ["加速持续时间", "s"],
  speed: ["移速加成", ""],
  speedPct: ["移速加成比例", "%"],
  moveSpeed: ["移动速度", ""],
  travelSpeed: ["突进速度", ""],
  sight: ["视野范围", ""],
  sightBonus: ["额外视野", ""],
  sightTime: ["视野持续时间", "s"],
  stealth: ["隐身持续时间", "s"],
  fade: ["渐隐时间", "s"],
  count: ["单位数量", ""],
  unitTime: ["单位持续时间", "s"],
  unitAttack: ["单位攻击力", ""],
  unitHealth: ["单位生命值", ""],
  unitHits: ["生命格数", ""],
  hitsRequired: ["摧毁所需攻击次数", ""],
  illusion: ["继承攻击比例", "%"],
  attack: ["攻击力加成", ""],
  attackPct: ["攻击力加成比例", "%"],
  attackSpeed: ["攻击速度加成", ""],
  range: ["攻击距离加成", ""],
  spellAmp: ["技能增强", "%"],
  outgoing: ["伤害增强", "%"],
  buffTime: ["强化持续时间", "s"],
  cooldownPct: ["冷却缩减比例", "%"],
  castRange: ["施法距离加成", ""],
  mana: ["每秒魔法回复", ""],
  manaPct: ["魔法回复比例", "%"],
  gold: ["额外金钱", ""],
  goldPct: ["金钱奖励比例", "%"],
  xp: ["经验收益", ""],
  xpPct: ["经验收益比例", "%"],
  attributes: ["单次属性成长", ""],
  damageGain: ["单次伤害成长", ""],
  healthGain: ["生命值成长", ""],
  armorGain: ["护甲成长", ""],
  manaGain: ["魔法回复成长", ""],
  manaLoss: ["魔法削减量", ""],
  cleanse: ["缩短受控时间", "s"],
  revival: ["复活延迟", "s"],
  traversal: ["特殊通行时长", "s"],
  observations: ["确认情报数", ""],
  statBonus: ["属性加成", ""],
  manaBudget: ["可用魔法增量", ""],
  granted: ["新增技能数", ""],
  areaBonus: ["作用半径加成", ""],
  extraEffects: ["额外生效次数", ""],
  chargeGain: ["获得层数", ""],
  stackProgress: ["每次击杀叠层进度", "%"],
  levelGain: ["额外等级或技能点", ""],
  itemsGained: ["获得物品数", ""],
  ampGain: ["技能增强成长", "%"],
} as const;
export type RatingAxis = keyof typeof RATING_AXES;
export const lowerIsBetter = (axis: RatingAxis) =>
  axis === "fade" || axis === "warp" || axis === "revival";

export interface Measure {
  axis: RatingAxis;
  value: number;
}
export interface RatedMeasure extends Measure {
  percentile: number;
  count: number;
}

export const DAMAGE_TYPES = ["physical", "magical", "pure"] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];
export interface DamageAmount {
  total: number;
  formula: string;
  condition?: string;
  /** The delivery window has a one-second floor. A missing duration is not an instant hit. */
  seconds?: number;
  timing?: string;
}
export interface DamageResult extends DamageAmount {
  dps?: number;
  effectiveDps?: number;
  effectiveTotal?: number;
  parts?: { type: DamageType; raw: number; taken: number }[];
  typeNote?: string;
}

export const OUTPUT_COLUMNS = ["dps", "effectiveDps", "totalDamage"] as const;
export type CalculationKey =
  PurposeRole | "primary" | (typeof OUTPUT_COLUMNS)[number];
export const calcKey = (key: CalculationKey) => `calc:${key}` as const;
export const isCalculatedColumn = (key: string) => key.startsWith("calc:");

export const isOutputColumn = (key: string) =>
  OUTPUT_COLUMNS.some((k) => calcKey(k) === key);

export type AbilityCalculation =
  | {
      role: PurposeRole;
      reason:
        | "inactive"
        | "level"
        | "sample"
        | "damage"
        | "timing"
        | "damageType"
        | "effect"
        | "resources"
        | "delivery"
        | "base";
    }
  | {
      role: PurposeRole;
      level: number;
      value: number;
      scenario?: ScenarioInfo;
      factors?: RatedMeasure[];
      damage?: DamageResult;
      output?: OutputInputs;
      impact?: Impact;
    };

/** Empirical mid-percentile: all lower results plus half the ties, including
 * this observation. Two observations give 25/75, never a spurious 0/100. */
export function rateMeasures(samples: ReadonlyMap<string, readonly Measure[]>) {
  const groups = new Map<RatingAxis, Array<{ id: string; value: number }>>();
  for (const [id, measures] of samples) {
    const strongest = new Map<RatingAxis, number>();
    for (const { axis, value } of measures) {
      if (!Number.isFinite(value)) continue;
      const current = strongest.get(axis);
      if (
        current === undefined ||
        (lowerIsBetter(axis) ? value < current : value > current)
      )
        strongest.set(axis, value);
    }
    for (const [axis, value] of strongest) {
      const group = groups.get(axis) ?? [];
      group.push({ id, value });
      groups.set(axis, group);
    }
  }
  const result = new Map<string, RatedMeasure[]>();
  for (const [axis, group] of groups) {
    const count = group.length;
    if (count < 2) continue;
    group.sort((a, b) =>
      lowerIsBetter(axis) ? b.value - a.value : a.value - b.value,
    );
    for (let start = 0; start < count;) {
      const value = group[start].value;
      let end = start + 1;
      while (end < count && group[end].value === value) end++;
      const percentile = ((start + end) * 50) / count;
      for (let index = start; index < end; index++) {
        const { id } = group[index];
        const scores = result.get(id) ?? [];
        scores.push({ axis, value, percentile, count });
        result.set(id, scores);
      }
      start = end;
    }
  }
  return result;
}

/** Only a single, already adjusted role value may become a score. */
export function ratingScore(factors: readonly RatedMeasure[]) {
  return factors.length === 1 ? factors[0].percentile : null;
}
