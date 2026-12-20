import { attributeRules } from "@/domain/attribute-rules";
import { B } from "@/domain/ability-purpose/benchmark";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import type { AttributeRelation } from "@/domain/attributes";
import { catalogNumericValue } from "@/presentation/catalog-table";
import type { Input } from "./formula";

// These units' own abilities are dependencies, never additional scored rows.
export const scenarioUnitOwners = new Set([
  "big_thunder_lizard_slam",
  "brewmaster_fire_pull",
  "lycan_summon_wolves_critical_strike",
  "lycan_summon_wolves_invisibility",
  "undying_tombstone_zombie_deathstrike",
]);
// The cost of detonating a Remnant belongs to its linked action.
export const scenarioCostOwners = new Set([
  "ember_spirit_activate_fire_remnant",
]);
// These fields are absolute. A changed unit should trigger a review, not
// silently turn a percentage into seconds, charges or mana points.
const absoluteFields = new Set([
  "AbilityCooldown",
  "AbilityManaCost",
  "AbilityManacost",
  "AbilityCastPoint",
  "AbilityChannelTime",
  "AbilityCharges",
  "AbilityChargeRestoreTime",
]);
export type SourceFields = Map<string, AttributeRelation | null>;

export function atHeroLevel(
  base: number | undefined,
  modifiers: unknown,
  progress?: Set<string>,
) {
  if (!Array.isArray(modifiers)) return base;
  const find = (key: string) => modifiers.filter((m) => m?.key === key);
  const gains = find("hero_levelup");
  if (!gains.length) return base;
  const intervals = find("levelup_interval");
  if (gains.length !== 1 || intervals.length > 1) return;
  const gain = catalogNumericValue(String(gains[0].value));
  const step = catalogNumericValue(String(intervals[0]?.value ?? 1));
  if (
    !Array.isArray(gain) ||
    gain.length !== 1 ||
    !Array.isArray(step) ||
    step.length !== 1
  )
    return;
  const interval = Number(step[0]);
  if (!Number.isInteger(interval) || interval <= 0) return;
  // First level is the published starting value. Apply completed growth intervals.
  const times = Math.floor((B.heroLevel - 1) / interval);
  const stepValue = Number(gain[0]);
  const computed = (base ?? 0) + times * stepValue;
  if (!Number.isFinite(computed)) return;
  // Equal decimal values (e.g. 1 + 14 × 0.1 and 2.4) should tie.
  const total = Number(computed.toFixed(10));
  progress?.add(
    `${base ?? 0} ${stepValue < 0 ? "−" : "+"} ${times} × ${Math.abs(stepValue)} = ${total}`,
  );
  return total;
}

/** All rows, including dependencies such as Lucent Beam, belong to this one
 * pinned snapshot. An ambiguous field is stored as null by the table builder. */
export function scenarioInput(
  sources: ReadonlyMap<string, SourceFields>,
  levels: Readonly<Record<string, number>>,
  level: StrengthLevel,
  owner: string,
  sourceCommit?: string,
  progress?: Set<string>,
  applyGrowth = true,
): Input {
  return (field, options) => {
    if (options?.attribute)
      return attributeRules(sourceCommit ?? null)?.[options.attribute];
    const id = options?.owner ?? owner;
    const maximum = levels[options?.rankOwner ?? id];
    const row = sources.get(id)?.get(field);
    if (!row || !Number.isInteger(maximum) || maximum < 1) return;
    if (options?.growthOnly)
      return atHeroLevel(undefined, row.modifiers, progress);
    if (
      absoluteFields.has(field) &&
      (row.displayPercent || row.value.includes("%"))
    )
      return;
    const values = catalogNumericValue(row.value);
    if (!Array.isArray(values)) return;
    const top = options?.parentLevel
      ? Math.min(maximum, levels[owner])
      : maximum;
    if (!Number.isInteger(top) || top < 1) return;
    const index = level === "max" ? top : Math.min(level, top);
    if (options?.ranks === "orbLevel")
      return values.length === 1 && values[0] === maximum ? index : undefined;
    if (!options?.owner && level !== "max" && level > maximum) return;
    if (options?.ranks === "orb") {
      // Invoked spells have one rank, but each element has eight base ranks.
      // The ninth data slot is not the base maximum.
      if (values.length !== 9 || !id.startsWith("invoker_")) return;
      return Number(values[(level === "max" ? 8 : level) - 1]);
    }
    // Several cast points have identical entries repeated for a different
    // number of ranks. Only a constant series is safe to use as a scalar.
    const scalar =
      values.length === 1 ||
      (field === "AbilityCastPoint" && values.every((v) => v === values[0]));
    if (
      !scalar &&
      values.length !== maximum &&
      !(
        (options?.ranks === "extended" ||
          (id === "leshrac_pulse_nova" &&
            field === "AbilityCooldown" &&
            values.length === 4)) &&
        values.length > maximum
      )
    )
      return;
    const base = Number(values[scalar ? 0 : index - 1]);
    if (!Number.isFinite(base)) return;
    return applyGrowth ? atHeroLevel(base, row.modifiers, progress) : base;
  };
}
