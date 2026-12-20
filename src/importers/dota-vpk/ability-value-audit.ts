import type { ParsedAbilityDataset } from "@/domain/abilities";
import { supportsValueEffects } from "@/domain/attribute-rules";
import { abilityValueRule } from "@/presentation/ability-value-effects";
import {
  abilityValueFields,
  effectiveAbility,
  parseModifier,
  type TooltipAbility,
} from "@/presentation/dota";

// Report candidates, never promote an ambiguous field based on its spelling.
export function auditValueEffects(
  dataset: ParsedAbilityDataset,
  commit: string,
) {
  const counts: Record<string, number> = {};
  const review: string[] = [];
  const unsupportedModifiers: string[] = [];
  const signatures: string[] = [];
  let skills = 0;
  for (const a of dataset.abilities) {
    if (
      a.definitionKind !== "ability" ||
      !["current", "indirect"].includes(a.catalogStatus)
    )
      continue;
    skills++;
    const skill: TooltipAbility = effectiveAbility({
      internal_name: a.internalName,
      display_name: null,
      description: null,
      behavior: a.behavior,
      damage_type: a.damageType,
      cast_range: a.castRange,
      channel_time: a.channelTime,
      cast_point: a.castPoint,
      damage: a.damage,
      cooldown: a.cooldown,
      mana_cost: a.manaCost,
      source_definition: a.source.resolvedDefinition,
      values: a.values.map((v) => ({
        value_key: v.valueKey,
        scalar_value: v.scalarValue,
        level_values: v.levelValues,
        modifiers: v.modifiers,
      })),
    });
    const keys = new Set(a.values.map((v) => v.valueKey.toLowerCase()));
    for (const [key, column] of Object.entries(abilityValueFields))
      if (skill[column] != null) keys.add(key);
    for (const field of keys) {
      const rule = abilityValueRule(skill, field);
      counts[rule] = (counts[rule] ?? 0) + 1;
      const name = a.internalName + "." + field;
      signatures.push(name + "=" + rule);
      if (
        rule === "parameter" &&
        /(?:damage|dps|heal|stun|cast_range|radius|cooldown|mana_cost|spell_amp|cast_speed|debuff_amp)/u.test(
          field,
        )
      )
        review.push(name);
    }
    for (const v of a.values)
      for (const modifier of v.modifiers) {
        const id = a.internalName + "." + v.valueKey + "." + modifier.key;
        signatures.push(id + "=" + JSON.stringify(modifier.value));
        if (
          (modifier.key.startsWith("special_bonus_") &&
            !parseModifier(modifier.value)) ||
          (/^(?:affected_by_aoe_increase|calculatespelldamagetooltip)$/iu.test(
            modifier.key,
          ) &&
            !["0", "1"].includes(String(modifier.value)))
        )
          unsupportedModifiers.push(id);
      }
  }
  return {
    supported: supportsValueEffects(commit),
    skills,
    counts,
    review: review.sort(),
    unsupportedModifiers: unsupportedModifiers.sort(),
    signatures: signatures.sort(),
  };
}
