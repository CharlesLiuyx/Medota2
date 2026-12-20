import { supportsValueEffects } from "@/domain/attribute-rules";
import type { FlatHeroStat, HeroTalent } from "@/domain/hero-build";
import type {
  InventoryCatalog,
  InventoryStatSource,
} from "@/domain/hero-inventory";
import {
  expressionDependencies,
  heroStatsAtLevel,
  type HeroStatCalculations,
} from "@/domain/hero-stats";
import { abilityWithTalents } from "./ability-talents";
import {
  abilityWithUpgrades,
  upgradeKinds,
  type HeroUpgrades,
} from "./ability-upgrades";
import {
  effectiveAbility,
  abilityValueFields,
  type TooltipAbility,
} from "./dota";

// Only fields with known spell semantics may inherit caster modifiers.
// Explicit Valve opt-outs override even a matching numeric field.
const damageFields = new Set([
  "abilitydamage",
  "damage",
  "damage_per_second",
  "damage_per_sec",
  "damage_per_tick",
  "burn_damage",
  "impact_damage",
  "initial_damage",
  "explosion_damage",
  "magic_damage",
  "application_damage",
  "tick_damage",
  "damage_min",
  "damage_max",
  "min_damage",
  "max_damage",
  "fissure_damage",
  "aftershock_damage",
  "echo_slam_initial_damage",
  "echo_slam_echo_damage",
  "dragon_slave_damage",
  "light_strike_array_damage",
  "shadowraze_damage",
  "blade_fury_damage",
  "quill_base_damage",
  "brain_sap_damage",
  "fireblast_damage",
  "impale_damage",
  "avalanche_damage",
  "nova_damage",
  "laser_damage",
  "gush_damage",
  "shrapnel_damage",
  "sand_storm_damage",
  "coil_initial_damage",
  "coil_break_damage",
  "missile_damage",
  "rot_damage",
  "pounce_damage",
  "bolt_damage",
  "magic_missile_damage",
  "strike_damage",
  "stomp_damage",
  "wave_damage",
  "burst_damage",
  "dps",
  "spear_damage",
  "beam_damage",
  "torrent_damage",
  "blast_damage",
  "lance_damage",
  "shock_damage",
  "crush_damage",
  "static_remnant_damage",
  "overload_damage",
]);
const debuffs = new Set([
  "stun_duration",
  "stun_duration_hero",
  "stun_duration_creep",
  "min_stun",
  "max_stun",
  "slow_duration",
  "silence_duration",
  "root_duration",
  "hex_duration",
  "disarm_duration",
  "fear_duration",
  "debuff_duration",
  "stun_time",
]);
const heals = new Set([
  "heal",
  "heal_amount",
  "heal_per_second",
  "heal_per_tick",
  "initial_heal",
  "health_restore",
]);
export function abilityValueRule(ability: TooltipAbility, field: string) {
  const key = field.toLowerCase();
  const row = ability.values.find((v) => v.value_key.toLowerCase() === key);
  const flag = (name: string) =>
    row?.modifiers?.find((m) => m.key.toLowerCase() === name)?.value;
  const behavior = String(ability.behavior)
    .split(/[,|]/u)
    .map((part) => part.trim().replace("DOTA_ABILITY_BEHAVIOR_", ""));
  if (
    key === "abilitycastrange" &&
    behavior.some((b) =>
      ["POINT", "UNIT_TARGET", "VECTOR_TARGETING"].includes(b),
    )
  )
    return "range";
  if (key === "abilitycooldown" || key === "abilitychargerestoretime")
    return "cooldown";
  if (key === "abilitymanacost") return "mana";
  if (key === "abilitycastpoint") return "cast";
  if (flag("affected_by_aoe_increase") === "1") return "area";
  if (flag("display_type") === "kDebuffDuration" || debuffs.has(key))
    return "debuff";
  if (heals.has(key)) return "heal";
  const damage = flag("calculatespelldamagetooltip");
  const type = String(flag("damagetypetooltip") ?? ability.damage_type);
  if (
    damage !== "0" &&
    type !== "DAMAGE_TYPE_NONE" &&
    (damage === "1" ||
      (damageFields.has(key) &&
        /^(?:DAMAGE_TYPE_)?(?:MAGICAL|PHYSICAL|PURE)$/u.test(type)))
  )
    return "damage";
  return "parameter";
}
export const relevantStats = {
  range: ["castRangeBonus", "castRangePercent"],
  cooldown: ["cooldownReduction"],
  mana: ["manaCostReduction"],
  cast: ["castSpeed"],
  area: ["spellAreaBonus", "spellArea"],
  damage: ["spellAmplification", "outgoingDamage"],
  heal: ["healingAmplification"],
  debuff: ["debuffAmplification"],
  parameter: [],
} satisfies Record<string, FlatHeroStat[]>;
type Rule = keyof typeof relevantStats;
function apply(
  rule: Rule,
  base: number,
  stats: ReturnType<typeof heroStatsAtLevel>,
) {
  if (base <= 0) return base;
  const factor = (pct: number | null) => Math.max(0, 1 + (pct ?? 0) / 100);
  const remaining = (pct: number | null) => factor(-(pct ?? 0));
  switch (rule) {
    case "range":
      return (
        (base + (stats.castRangeBonus ?? 0)) * factor(stats.castRangePercent)
      );
    case "cooldown":
      return base * remaining(stats.cooldownReduction);
    case "mana":
      return base * remaining(stats.manaCostReduction);
    case "cast":
      return base * remaining(stats.castSpeed);
    case "area":
      return (base + (stats.spellAreaBonus ?? 0)) * factor(stats.spellArea);
    case "damage":
      return (
        base * factor(stats.spellAmplification) * factor(stats.outgoingDamage)
      );
    case "heal":
      return base * factor(stats.healingAmplification);
    case "debuff":
      return base * factor(stats.debuffAmplification);
    case "parameter":
      return base;
  }
}
function vector(ability: TooltipAbility, key: string) {
  const row = ability.values.find((v) => v.value_key.toLowerCase() === key);
  const raw = row
    ? row.level_values.length
      ? row.level_values
      : row.scalar_value
    : ability[abilityValueFields[key]];
  if (raw == null) return null;
  const parts = Array.isArray(raw)
    ? raw.map(String)
    : String(raw).trim().split(/\s+/u);
  if (
    !parts.length ||
    parts.some((v) => !/^[+-]?(?:\d+\.?\d*|\.\d+)%?$/u.test(v))
  )
    return null;
  const values = parts.map((v) => Number(v.replace(/%$/u, "")));
  return values.every(Number.isFinite) ? values : null;
}

export interface ValueBuild {
  commit: string | null;
  upgrades: HeroUpgrades;
  talents: readonly HeroTalent[];
  selected: readonly string[];
  sources: readonly InventoryStatSource[];
}

// Replay the same immutable projections as the card. Each row is a running
// result, so overrides, multiplication and duplicate unique groups stay visible.
export function abilityValueEffects(
  source: TooltipAbility,
  field: string,
  build: ValueBuild,
) {
  const key = field.toLowerCase();
  const rule = abilityValueRule(source, key);
  const stats: readonly FlatHeroStat[] = relevantStats[rule];
  const base = vector(effectiveAbility(source), key);
  let values = base;
  const steps: Array<{
    id: string;
    name: string;
    enName?: string;
    values: number[];
  }> = [];
  const alternatives = new Set<string>();
  function update(
    next: number[] | null,
    from: { id: string; name: string; enName?: string },
  ) {
    if (
      next &&
      (!values ||
        next.length !== values.length ||
        next.some((n, i) => n !== values?.[i]))
    )
      steps.push({
        id: from.id,
        name: from.name,
        enName: from.enName,
        values: next,
      });
    values = next;
  }
  const upgrades = { scepter: false, shard: false };
  for (const kind of upgradeKinds) {
    const projected = abilityWithUpgrades(source, {
      ...upgrades,
      [kind]: true,
    });
    const next = vector(projected.ability, key);
    const name = kind === "scepter" ? "阿哈利姆神杖" : "阿哈利姆魔晶";
    if (build.upgrades[kind]) {
      upgrades[kind] = true;
      update(next, { id: kind, name });
    } else if (next && String(next) !== String(values)) alternatives.add(name);
  }
  const upgraded = abilityWithUpgrades(source, upgrades).ability;
  const row = source.values.find((v) => v.value_key.toLowerCase() === key);
  const ids: string[] = [];
  for (const modifier of row?.modifiers ?? []) {
    const talent = build.talents.find((t) => t.id === modifier.key);
    if (!talent || ids.includes(talent.id)) continue;
    if (!build.selected.includes(talent.id)) {
      alternatives.add(talent.name);
      continue;
    }
    ids.push(talent.id);
    update(vector(abilityWithTalents(upgraded, ids).ability, key), talent);
  }
  const supported = supportsValueEffects(build.commit);
  const configured = values;
  if (supported && configured && stats.length) {
    const modifiers: InventoryStatSource["modifiers"] = [];
    for (const entry of build.sources) {
      const matching = entry.modifiers.filter(
        (m) => m.kind === "flat" && stats.includes(m.stat),
      );
      if (!matching.length) continue;
      modifiers.push(...matching);
      const totals = heroStatsAtLevel({}, 1, build.commit, modifiers);
      update(
        configured.map((n) => Number(apply(rule, n, totals).toFixed(6))),
        entry,
      );
    }
  }
  return { rule, base, values, steps, alternatives, stats, supported };
}

export function statModifierInputs(
  expr: HeroStatCalculations[keyof HeroStatCalculations],
  stat: keyof HeroStatCalculations,
) {
  const keys = expressionDependencies(expr).filter((k) =>
    /^(flat|percent):/u.test(k),
  );
  if (["evasion", "magicResistance"].includes(stat))
    keys.push("resistance:" + stat);
  if (["manaCostReduction", "cooldownReduction"].includes(stat))
    keys.push("flat:" + stat);
  return keys;
}

export function availableValueSources(
  catalog: InventoryCatalog,
  inputs: readonly string[],
  talents: readonly HeroTalent[],
  selected: readonly string[],
  attackType: string,
) {
  const relevant = (effects: InventoryStatSource["modifiers"]) =>
    effects.some(
      (m) =>
        (!("attackType" in m) ||
          !m.attackType ||
          m.attackType === attackType) &&
        inputs.includes(m.kind + ":" + m.stat),
    );
  const entries = [
    ...catalog.items,
    ...catalog.neutralTiers.flatMap((t) => [...t.items, ...t.enchantments]),
  ].filter(
    (item) =>
      relevant(item.effects) || item.choices.some((c) => relevant(c.effects)),
  );
  return [
    ...entries.map((item) => ({ name: item.zhName, enName: item.enName })),
    ...catalog.statuses.filter(
      (s) => relevant(s.effects) || s.levels?.some((l) => relevant(l.effects)),
    ),
    ...talents.filter((t) => !selected.includes(t.id) && relevant(t.effects)),
  ];
}
