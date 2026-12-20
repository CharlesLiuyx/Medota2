import { B } from "@/domain/ability-purpose/benchmark";
import {
  DAMAGE_TYPES,
  type DamageAmount,
  type DamageResult,
  type DamageType,
} from "@/domain/ability-purpose/ratings";
import { physicalDamageMultiplier } from "@/domain/attribute-mechanics";
import type { SourceFields } from "./source";

export interface RawDamage extends DamageAmount {
  split?: Partial<Record<DamageType, number>>;
}

type Source = { type: DamageType; note?: string };

const multipliers: Record<DamageType, number> = {
  physical: physicalDamageMultiplier(B.targetArmor),
  magical: 1 - B.targetMagicResistance / 100,
  pure: 1,
};
export const damageFactor = (type: DamageType) => multipliers[type];

// Only the reviewed effect (e.g. a triggered attack or a reflected spell)
// has this type. Never fill the catalog's source column or guess for new IDs.
const attacks = new Set([
  "batrider_smoldering_resin",
  "chaos_knight_chaos_strike",
  "dawnbreaker_luminosity",
  "jakiro_double_trouble",
  "juggernaut_blade_dance",
  "kez_falcon_rush",
  "kez_grappling_claw",
  "kez_shodo_sai",
  "legion_commander_moment_of_courage",
  "luna_moon_glaive",
  "lycan_shapeshift",
  "lycan_summon_wolves",
  "magnataur_empower",
  "muerta_gunslinger",
  "phantom_assassin_coup_de_grace",
  "phantom_assassin_phantom_strike",
  "skeleton_king_mortal_strike",
  "sniper_keen_scope",
  "sven_great_cleave",
  "tusk_walrus_punch",
]);
const spells = new Set([
  "dark_seer_normal_punch",
  "dark_seer_wall_of_replica",
  "disruptor_electromagnetic_repulsion",
  "doom_bringer_lvl_pain",
  "earthshaker_slugger",
  "phoenix_dying_light",
  "shadow_shaman_urnaconda",
  "techies_minefield_sign",
]);
const triggered = new Map([
  ["bristleback_bristleback", "bristleback_quill_spray"],
  ["bristleback_hairball", "bristleback_quill_spray"],
  ["death_prophet_witchcraft", "death_prophet_exorcism"],
  ["witch_doctor_voodoo_switcheroo", "witch_doctor_death_ward"],
  ["pangolier_rollup", "pangolier_gyroshell"],
]);

function declaredType(value: string | undefined): DamageType | undefined {
  switch (value) {
    case "DAMAGE_TYPE_MAGICAL":
      return "magical";
    case "DAMAGE_TYPE_PHYSICAL":
      return "physical";
    case "DAMAGE_TYPE_PURE":
      return "pure";
  }
}

export function damageSource(
  owner: string,
  sources: ReadonlyMap<string, SourceFields>,
): Source | undefined {
  const field = (id: string) => sources.get(id)?.get("AbilityUnitDamageType");
  const row = field(owner);
  if (row === null) return; // ambiguous
  const type = declaredType(row?.value);
  // Roll Up delivers Rolling Thunder's hit, not the wrapper spell.
  if (type && owner !== "pangolier_rollup") return { type };
  if (
    !type &&
    row &&
    (row.value !== "DAMAGE_TYPE_NONE" ||
      (owner !== "doom_bringer_lvl_pain" && owner !== "techies_minefield_sign"))
  )
    return;
  const other = triggered.get(owner);
  if (other) {
    const linked = declaredType(field(other)?.value);
    if (linked)
      return { type: linked, note: "按同版本被触发技能的伤害类型结算。" };
    return;
  }
  if (attacks.has(owner))
    return { type: "physical", note: "按基准普通攻击计算物理伤害。" };
  if (spells.has(owner))
    return { type: "magical", note: "按本次技能效果估算为魔法伤害。" };
  if (
    owner === "nyx_assassin_spiked_carapace" ||
    owner === "shadow_demon_disseminate"
  )
    return { type: "magical", note: "假设受到魔法伤害，返还同类型伤害。" };
  if (owner === "spectre_dispersion")
    return { type: "physical", note: "假设受到物理攻击，返还同类型伤害。" };
}

export function damageWindow(
  span: { value: number; formula: string } | undefined,
): Pick<DamageAmount, "seconds" | "timing"> {
  if (!span || !Number.isFinite(span.value) || span.value <= 0) return {};
  return {
    seconds: Math.max(1, span.value),
    ...(span.formula !== String(Math.max(1, span.value))
      ? { timing: span.formula }
      : {}),
  };
}

// Normalize floating-point noise before grouping ties, never round to display precision.
const rate = (amount: number, seconds: number) =>
  Number((amount / seconds).toFixed(10));
export function resolveDamage(
  { split, ...raw }: RawDamage,
  source?: Source,
): DamageResult {
  const { total, seconds } = raw;
  if (seconds === undefined || seconds < 1 || !Number.isFinite(seconds))
    return raw;
  const result: DamageResult = { ...raw, dps: rate(total, seconds) };
  const components = split ?? (source && { [source.type]: total });
  if (!components) return result;
  const parts = [];
  let effectiveTotal = 0;
  for (const type of DAMAGE_TYPES) {
    const amount = components[type];
    if (amount === undefined) continue;
    const taken = amount * damageFactor(type);
    if (!(amount >= 0) || !Number.isFinite(taken)) return result;
    parts.push({ type, raw: amount, taken });
    effectiveTotal += taken;
  }
  if (
    !parts.length ||
    Math.abs(parts.reduce((sum, p) => sum + p.raw, 0) - total) > 1e-8
  )
    return result;
  const typeNote = split ? "各段分别应用目标减免后相加。" : source?.note;
  return {
    ...result,
    parts,
    effectiveTotal,
    effectiveDps: rate(effectiveTotal, seconds),
    ...(typeNote ? { typeNote } : {}),
  };
}
