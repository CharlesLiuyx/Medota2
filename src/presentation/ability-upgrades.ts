import {
  abilitySourceField,
  effectiveAbility,
  modifiedValues,
  numbers,
  parseModifier,
  textValues,
  type TooltipAbility,
} from "./dota";
import type { Locale } from "@/i18n/locale";

export type HeroUpgrades = { scepter: boolean; shard: boolean };
export const upgradeKinds = ["scepter", "shard"] as const;
type UpgradeKind = keyof HeroUpgrades;
export type UpgradeChoices = Partial<Record<UpgradeKind, string>>;

export function upgradeBranch(ability: TooltipAbility, kind: UpgradeKind) {
  const id = abilitySourceField(
    ability,
    kind === "scepter" ? "ScepterUpgradeID" : "ShardUpgradeID",
  );
  return id && /^[1-9]\d*$/.test(id) ? id : undefined;
}

export function upgradeKey(ability: TooltipAbility, kind: UpgradeKind) {
  const id = upgradeBranch(ability, kind);
  return `special_bonus_${kind}${id ? "_" + id : ""}`;
}

/** Full previews show each option. In the equipped build only the chosen group applies. */
export function activeUpgrades(
  ability: TooltipAbility,
  equipped: HeroUpgrades,
  choices: UpgradeChoices,
) {
  const result = { ...equipped };
  for (const kind of upgradeKinds) {
    const id = upgradeBranch(ability, kind);
    if (id && choices[kind] !== id) result[kind] = false;
  }
  return result;
}

/** Some passive unlocks use an explicit enabled switch instead of IsGrantedBy. */
export function requiredUpgrade(ability: TooltipAbility) {
  return upgradeKinds.find(
    (kind) =>
      ability[`is_granted_by_${kind}`] ||
      (ability[`has_${kind}_upgrade`] &&
        ability.values.some(
          (row) =>
            row.value_key === "enabled" &&
            (row.level_values[0] ?? row.scalar_value) === "0" &&
            row.modifiers?.some(
              (m) =>
                m.key === `special_bonus_${kind}` &&
                modifiedValues(["0"], m.value)?.[0] === "1",
            ),
        )),
  );
}

export function upgradeDescription(ability: TooltipAbility, kind: UpgradeKind) {
  return (
    ability[`${kind}_description`] ||
    (requiredUpgrade(ability) === kind ? ability.description : null)
  );
}

/** Prefer the playable loadout over grant-only definitions retained by Valve.
 * Never promote a stale localization token on its own to a gameplay relation. */
export function heroUpgradeTargets<T extends TooltipAbility>(
  skills: readonly T[],
  kind: UpgradeKind,
) {
  const candidates = skills.filter(
    (a) =>
      (a[`has_${kind}_upgrade`] || requiredUpgrade(a) === kind) &&
      upgradeDescription(a, kind)?.trim(),
  );
  const equipped = candidates.filter((a) => a.relation_kind === "loadout");
  return equipped.length ? equipped : candidates;
}

/** Valve's bonus_X token describes the magnitude of the modifier, not the new total. */
export function upgradeTextValues(
  source: TooltipAbility,
  preview: TooltipAbility,
  kind: UpgradeKind,
  locale: Locale,
) {
  const values = textValues(preview.values, preview, locale);
  const modifierKey = upgradeKey(source, kind);
  for (const row of source.values) {
    const key = `bonus_${row.value_key.toLowerCase()}`;
    const matches = row.modifiers?.filter((m) => m.key === modifierKey);
    if (values[key] !== undefined || matches?.length !== 1) continue;
    const change = parseModifier(matches[0].value);
    if (change)
      values[key] = numbers(
        change.map((part) => String(Math.abs(part.amount))),
        locale,
      );
  }
  return values;
}

/** The same-version descriptions explicitly subtract these flat seconds.
 * Conditional refunds and unrelated auxiliary fields are not flat reductions. */
const flatCooldown: Readonly<Record<string, UpgradeKind>> = {
  winter_wyvern_cold_embrace: "shard",
  marci_unleash: "scepter",
};
/** Upgrade-specific values may omit a base: Valve's special-only fields start at 0. */
export function abilityWithUpgrades(
  source: TooltipAbility,
  upgrades: HeroUpgrades,
): {
  ability: TooltipAbility;
  applied: Array<"scepter" | "shard">;
  unresolved: string[];
  required: "scepter" | "shard" | null;
} {
  const ability = effectiveAbility(source);
  const applied = new Set<"scepter" | "shard">();
  const unresolved: string[] = [];
  const keys = {
    scepter: upgradeKey(source, "scepter"),
    shard: upgradeKey(source, "shard"),
  };
  const values = ability.values.map((row) => {
    let projected = row.level_values.length
      ? row.level_values
      : [row.scalar_value ?? "0"];
    let changed = false;
    for (const kind of upgradeKinds) {
      if (!upgrades[kind]) continue;
      const modifiers =
        row.modifiers?.filter((modifier) => modifier.key === keys[kind]) ?? [];
      if (!modifiers.length) continue;
      const next =
        modifiers.length === 1
          ? modifiedValues(projected, modifiers[0].value)
          : null;
      if (!next) {
        unresolved.push(row.value_key);
        projected = [];
      } else {
        projected = next;
        applied.add(kind);
      }
      changed = true;
    }
    return changed
      ? { ...row, level_values: projected, scalar_value: null }
      : row;
  });
  const kind = flatCooldown[source.internal_name];
  const cooldown = values.find(
    (row) => row.value_key.toLowerCase() === "abilitycooldown",
  );
  if (
    kind &&
    upgrades[kind] &&
    !cooldown?.modifiers?.some((m) => m.key === `special_bonus_${kind}`)
  ) {
    const reduction = values.find(
      (row) =>
        row.value_key === `${kind}_cooldown_reduction` &&
        row.modifiers?.some((m) => m.key === `special_bonus_${kind}`),
    );
    const seconds = reduction?.level_values;
    if (seconds?.length && typeof ability.cooldown === "string") {
      const adjusted = seconds.every((s) => /^\d+(?:\.\d+)?$/.test(s))
        ? modifiedValues(
            ability.cooldown.trim().split(/\s+/),
            seconds.map((s) => "-" + s).join(" "),
          )
        : null;
      if (adjusted) {
        const levels = adjusted.map((n) => String(Math.max(0, Number(n))));
        ability.cooldown = levels.join(" ");
        if (cooldown)
          values[values.indexOf(cooldown)] = {
            ...cooldown,
            level_values: levels,
            scalar_value: null,
          };
      } else unresolved.push("AbilityCooldown");
    }
  }
  return {
    ability: effectiveAbility({
      ...ability,
      source_definition: undefined,
      values,
    }),
    applied: [...applied],
    unresolved,
    required: requiredUpgrade(source) ?? null,
  };
}
