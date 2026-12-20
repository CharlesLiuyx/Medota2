import type { PurposeFilter } from "@/domain/ability-purpose/filter";
import {
  calcKey,
  OUTPUT_COLUMNS,
  type CalculationKey,
} from "@/domain/ability-purpose/ratings";
import {
  METRIC_TAGS,
  STRENGTH_METRICS,
} from "@/domain/ability-purpose/strength";
import {
  PATH_KEYS,
  PURPOSE_KEYS,
  PURPOSE_TAGS,
  ROLE_KEYS,
  type PurposePath,
  type PurposeRole,
  type PurposeTag,
} from "@/domain/ability-purpose/taxonomy";
import { attributeDefinition } from "@/domain/attributes";
import { translate } from "@/i18n/messages";
import {
  catalogAttributeColumnKey,
  type CatalogAttributeColumn,
  type CatalogComparisonColumn,
} from "./catalog-table-columns";

// These are table views over individual source parameters, never attribute IDs.
export const ABILITY_STAT_LABELS = {
  primary: "关键属性",
  damage: "伤害",
  dps: "每秒伤害参数",
  scaling: "伤害比例",
  control: "控制时长",
  stun: "眩晕时间",
  root: "缠绕时间",
  silence: "沉默时间",
  slow: "移动减速",
  weaken: "削弱幅度",
  heal: "治疗与回复",
  shield: "护盾与格挡",
  defense: "减伤与抗性",
  distance: "位移距离",
  movement: "移动速度",
  vision: "视野范围",
  concealment: "视野与隐身时间",
  count: "单位数量",
  unitAttack: "单位攻击力",
  unitHealth: "单位生命值",
  attack: "攻击力加成",
  attackSpeed: "攻击速度",
  buff: "其他增益",
  gold: "金钱收益",
  xp: "经验收益",
  growth: "成长数值",
  duration: "持续时间",
  radius: "作用范围",
} as const;
export type AbilityStat = keyof typeof ABILITY_STAT_LABELS;
export const statKey = (stat: AbilityStat) => `effect:${stat}` as const;

export const CALCULATION_LABELS = {
  primary: "主作用分",
  damage: "输出综合分",
  dps: "每秒伤害",
  effectiveDps: "减免后 DPS",
  totalDamage: "总伤害",
  disable: "限制综合分",
  protect: "保护综合分",
  mobility: "机动综合分",
  intel: "情报综合分",
  forces: "增兵综合分",
  empower: "强化综合分",
  growth: "发育综合分",
} satisfies Record<CalculationKey, string>;

export const abilityCalculationColumns: CatalogComparisonColumn[] = (
  Object.keys(CALCULATION_LABELS) as CalculationKey[]
).map((id) => ({
  comparison: true,
  key: calcKey(id),
  field: calcKey(id),
  zh: CALCULATION_LABELS[id],
  en: translate("en", CALCULATION_LABELS[id]),
}));

export interface AbilityStatPart {
  attributeId: string;
  field: string;
  zh: string;
  en: string;
  value: string;
}

export interface AbilityStatCell {
  parts: AbilityStatPart[];
}

export const abilityComparisonColumns: CatalogComparisonColumn[] = (
  Object.keys(ABILITY_STAT_LABELS) as AbilityStat[]
).map((stat) => ({
  comparison: true,
  key: statKey(stat),
  field: statKey(stat),
  zh: ABILITY_STAT_LABELS[stat],
  en: translate("en", ABILITY_STAT_LABELS[stat]),
}));

function sourceColumn(
  attributeId: string,
  field: string,
): CatalogAttributeColumn {
  const { zh, en } = attributeDefinition(attributeId)!;
  return {
    key: catalogAttributeColumnKey(attributeId, field),
    attributeId,
    field,
    zh,
    en,
  };
}
const rawColumns = {
  range: sourceColumn("cast-range", "AbilityCastRange"),
  damageType: sourceColumn("damage-type", "AbilityUnitDamageType"),
  dispel: sourceColumn("dispel-type", "SpellDispellableType"),
  immunity: sourceColumn("spell-immunity", "SpellImmunityType"),
  channel: sourceColumn("channel-time", "AbilityChannelTime"),
  castPoint: sourceColumn("cast-point", "AbilityCastPoint"),
};
const baseKeys = {
  cooldown: "AbilityCooldown",
  mana: "AbilityManaCost",
};
export const damageTypeColumn = rawColumns.damageType.key;
// Headings only. Availability and values always come from the pinned manifest.
export const pendingAbilityColumns = [
  ...abilityCalculationColumns,
  ...abilityComparisonColumns,
  ...Object.values(rawColumns),
];
type Priority = AbilityStat | keyof typeof rawColumns | keyof typeof baseKeys;
export function isAbilityStat(name: string): name is AbilityStat {
  return Object.hasOwn(ABILITY_STAT_LABELS, name);
}

export const roleColumns = {
  damage: [
    "damage",
    "dps",
    "damageType",
    "scaling",
    "radius",
    "range",
    "cooldown",
    "mana",
  ],
  disable: [
    "control",
    "slow",
    "weaken",
    "duration",
    "radius",
    "range",
    "cooldown",
    "mana",
    "dispel",
    "immunity",
  ],
  protect: [
    "heal",
    "shield",
    "defense",
    "duration",
    "range",
    "radius",
    "cooldown",
    "mana",
    "dispel",
  ],
  mobility: ["movement", "distance", "range", "duration"],
  intel: ["vision", "concealment", "duration", "radius", "range"],
  forces: ["count", "duration", "unitAttack", "unitHealth", "range"],
  empower: ["attack", "attackSpeed", "buff", "duration", "range", "radius"],
  growth: ["growth", "gold", "xp", "duration"],
} satisfies Record<PurposeRole, Priority[]>;

const pathRoles: Partial<Record<PurposePath, PurposeRole>> = {
  siege: "damage",
  direct: "damage",
  attacks: "empower",
  units: "forces",
  retaliation: "damage",
  lane: "damage",
  save: "protect",
  defend: "protect",
  fortify: "protect",
  suppress: "disable",
  scout: "intel",
};
const focusColumns: Partial<Record<PurposeTag, Priority>> = {
  hit: "damage",
  dot: "dps",
  percentage: "scaling",
  crit: "scaling",
  cleave: "scaling",
  stun: "stun",
  root: "root",
  silence: "silence",
  slow: "slow",
  weaken: "weaken",
  armorLoss: "weaken",
  magicLoss: "weaken",
  attackSlow: "weaken",
  amplify: "weaken",
  heal: "heal",
  regen: "heal",
  barrier: "shield",
  damageBlock: "shield",
  mitigate: "defense",
  resistance: "defense",
  armor: "defense",
  haste: "movement",
  blink: "range",
  jump: "distance",
  dash: "distance",
  vision: "vision",
  trueSight: "vision",
  invisible: "concealment",
  illusion: "count",
  summon: "count",
  attack: "attack",
  attackSpeed: "attackSpeed",
  spellAmp: "buff",
  mana: "buff",
  gold: "gold",
  xp: "xp",
  permanent: "growth",
  castRange: "range",
  area: "radius",
  channel: "channel",
};

function tableKey(name: Priority) {
  if (isAbilityStat(name)) return statKey(name);
  return name === "cooldown" || name === "mana"
    ? baseKeys[name]
    : rawColumns[name].key;
}

/** Order depends on the active query, never the first page, language or click order. */
export function abilityTablePlan(
  filter?: PurposeFilter,
  ranked = Boolean(filter?.metric),
) {
  const metric = filter?.metric;
  const metricTag = metric && METRIC_TAGS[STRENGTH_METRICS[metric].input];
  const tags = PURPOSE_KEYS.filter((tag) => filter?.tags.includes(tag));
  const paths = PATH_KEYS.filter((path) => filter?.paths.includes(path));
  const requested = new Set(filter?.roles);
  for (const tag of tags) {
    const role = PURPOSE_TAGS[tag].role;
    if (role) requested.add(role);
  }
  const metricRole = metricTag && PURPOSE_TAGS[metricTag].role;
  if (metricRole) requested.add(metricRole);
  if (!requested.size)
    for (const path of paths) {
      const role = pathRoles[path];
      if (role) requested.add(role);
    }
  const roles = ROLE_KEYS.filter((role) => requested.has(role));
  const leading = new Set<string>(["entity"]);
  if (ranked) leading.add("strength");
  if (!roles.length) leading.add("category");
  const focused = new Set<Priority>();
  const focus = (tag: PurposeTag) => {
    const name = focusColumns[tag];
    if (name) {
      focused.add(name);
      leading.add(tableKey(name));
    }
  };
  if (metricTag) focus(metricTag);
  if (metric === "stunCooldown") leading.add(baseKeys.cooldown);
  if (metric === "stunMana") leading.add(baseKeys.mana);
  for (const tag of tags) focus(tag);
  if (!roles.length) leading.add(statKey("primary"));

  const specificControl = (["stun", "root", "silence"] as const).some((stat) =>
    focused.has(stat),
  );
  // Keep the context of the selected effect ahead of unrelated secondary stats.
  if (focused.has("dps")) leading.add(statKey("duration"));
  if (metric || (specificControl && roles.length === 1)) {
    if (metricTag === "hit") leading.add(damageTypeColumn);
    leading.add(rawColumns.range.key);
    leading.add(statKey("radius"));
    leading.add(baseKeys.cooldown);
    leading.add(baseKeys.mana);
  }
  // A named effect or strength metric stays first. Otherwise put the scores
  // and their damage measures beside the frozen ability.
  // A single-target hero score must not stand in for the building comparison.
  const structures =
    metric === "structure" ||
    (!filter?.roles.length &&
      !tags.length &&
      !metric &&
      paths.length > 0 &&
      paths.every(
        (path) =>
          path === "siege" || path === "direct" || path === "retaliation",
      ));
  const calculations = roles.length
    ? roles.filter((role) => role !== "damage" || !structures).map(calcKey)
    : [calcKey("primary")];
  if (roles.includes("damage") && !structures)
    calculations.push(...OUTPUT_COLUMNS.map(calcKey));
  for (const key of calculations) leading.add(key);
  // Give each selected role its first column before adding secondary fields.
  const groups = roles.map((role) =>
    roleColumns[role].filter((key) => key !== "control" || !specificControl),
  );
  for (let i = 0; groups.some((group) => i < group.length); i++) {
    for (const group of groups) if (group[i]) leading.add(tableKey(group[i]));
  }
  const columns = [...leading];
  const position =
    ranked || !roles.length
      ? 3
      : focused.size
        ? 2
        : 1 +
          calculations.length +
          (roles.includes("damage") && !structures ? 0 : 1);
  columns.splice(position, 0, "purpose");
  for (const key of [
    baseKeys.cooldown,
    baseKeys.mana,
    "owners",
    "category",
    "behavior",
    "upgrades",
    "description",
  ])
    if (!leading.has(key)) columns.push(key);
  const related = [
    rawColumns.castPoint.key,
    rawColumns.range.key,
    rawColumns.channel.key,
    rawColumns.dispel.key,
    rawColumns.immunity.key,
  ];
  if (roles.includes("disable"))
    related.unshift(statKey("stun"), statKey("root"), statKey("silence"));
  if (roles.includes("damage")) related.unshift(statKey("duration"));
  // A saved root-only view must not replace general control or stun columns.
  const profile = [
    ...roles,
    ...(structures ? ["structure"] : []),
    ...[...focused].sort().map((name) => `by-${name}`),
  ].join("+");
  return { profile, defaults: columns, related };
}

/** Preserve all version-specific raw fields after the chosen and recommended ones. */
export function prioritizeAbilityColumns<T extends { key: string }>(
  options: T[],
  selected: string[],
  defaults: string[],
) {
  const pending = new Map(options.map((option) => [option.key, option]));
  const result: T[] = [];
  for (const key of [...selected, ...defaults]) {
    const option = pending.get(key);
    if (option) {
      result.push(option);
      pending.delete(key);
    }
  }
  return result.concat([...pending.values()]);
}
