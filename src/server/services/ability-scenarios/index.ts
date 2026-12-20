import {
  DAMAGE_TYPES,
  type DamageType,
  type Measure,
} from "@/domain/ability-purpose/ratings";
import {
  effectRules,
  initial742Effects,
  earlierEffects,
  type EffectRole,
} from "./effects";
import type { ScenarioVersion } from "@/domain/ability-purpose/benchmark";
import { damageWindow, damageFactor, type RawDamage } from "./mitigation";
import { damageRules, earlierDamage } from "./damage";
import { evaluate, type Input } from "./formula";

export function scenarioDamage(
  owner: string,
  version: ScenarioVersion,
  read: Input,
  type?: DamageType,
): { damage: RawDamage; note: string; triggerSeconds?: number } | undefined {
  const rule =
    (version === "7.41" ? earlierDamage[owner] : undefined) ??
    damageRules[owner];
  if (!rule || !Object.hasOwn(rule, "value")) return;
  let triggerSeconds: number | undefined;
  if (rule.prerequisite !== undefined) {
    const trigger = evaluate(rule.prerequisite, read);
    if (!trigger || trigger.value <= 0) return;
    triggerSeconds = trigger.value;
  }
  const timing = damageWindow(evaluate(rule.span ?? 1, read));
  const { value, note } = rule;
  if (typeof value !== "object" || "byHealth" in value) {
    // Health-dependent ticks see HP lost after the previous tick's defenses.
    const expr =
      typeof value !== "object"
        ? value
        : type && value.byHealth(damageFactor(type));
    if (expr === undefined) return;
    const result = evaluate(expr, read);
    if (!result || result.value < 0) return;
    return {
      note,
      triggerSeconds,
      damage: { total: result.value, formula: result.formula, ...timing },
    };
  }

  const split: RawDamage["split"] = {};
  const terms: string[] = [];
  let total = 0;
  for (const component of DAMAGE_TYPES) {
    const expr = value[component];
    if (expr === undefined) continue;
    const result = evaluate(expr, read);
    if (!result || result.value < 0) return;
    split[component] = result.value;
    total += result.value;
    terms.push(result.formula);
  }
  if (!terms.length || !Number.isFinite(total)) return;
  return {
    note,
    triggerSeconds,
    damage: { total, formula: terms.join(" + "), split, ...timing },
  };
}

export function scenarioEffect(
  owner: string,
  role: EffectRole,
  version: ScenarioVersion,
  level: number,
  read: Input,
) {
  const rule =
    (version === "7.41"
      ? earlierEffects[role]?.[owner]
      : version === "7.42"
        ? initial742Effects[role]?.[owner]
        : undefined) ?? effectRules[role]?.[owner];
  if (!rule || !Object.hasOwn(rule, "value")) return;
  if (rule.minLevel && level < rule.minLevel)
    return { inactive: true as const };
  const measures: Measure[] = [];
  const traces: string[] = [];
  for (const part of [rule, rule.extra]) {
    if (!part) continue;
    const result = evaluate(part.value, read);
    if (!result || result.value < 0) return;
    measures.push({ axis: part.axis, value: result.value });
    traces.push(result.formula);
  }
  return {
    inactive: false as const,
    measures,
    replaces: rule.replaces,
    note: rule.note,
    formula: traces.join(" · "),
  };
}
