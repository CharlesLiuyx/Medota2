import {
  PURPOSE_TAGS,
  type BuildingPath,
  type PurposeRole,
  type PurposeTag,
} from "./taxonomy";
import type { StrengthInputs } from "./strength";

export type Requirement =
  "shard" | "scepter" | `talent:${string}` | `facet:${string}`;

export type PurposeScope = "base" | "scepter" | "shard" | "both" | "upgraded";
export type PurposeMode = "any" | "all" | "cast";
export const RECIPIENTS = {
  hero: "敌方英雄",
  creep: "敌方普通单位",
  ally: "友军",
  self: "自身",
  structure: "建筑",
  unit: "召唤单位",
} as const;
export type Recipient = keyof typeof RECIPIENTS;

export interface EffectSet {
  tags: readonly PurposeTag[];
  buildings?: readonly BuildingPath[];
  wave?: boolean;
}

export interface Condition {
  requires?: readonly Requirement[];
  excludes?: readonly Requirement[];
}

export interface EffectBranch extends EffectSet, Condition {
  talentLevel?: number;
  remove?: readonly PurposeTag[];
  /** These recipients and circumstances qualify only this effect. */
  target?: Recipient | "enemy";
  note?: string;
}

/** A separately reviewed event. Sharing a spell or a configuration alone is insufficient. */
export interface CastEvent extends EffectSet, Condition {
  target: Recipient;
  phase: "hit" | "activation" | "attack" | "impact" | "expiry" | "channel";
}

export interface AbilityAnnotation extends EffectSet, Condition {
  /** The first tag is the principal effect at first legal acquisition. */
  branches?: readonly EffectBranch[];
  events?: readonly CastEvent[];
  facets?: readonly string[];
  /** Display names are translated independently from stable option IDs. */
  facetNames?: Readonly<Record<string, string>>;
  carrier?: "bear" | "summon" | "clone";
  needs?: string;
  note?: string;
  strength?: StrengthInputs;
}

export type AbilityPurpose =
  | (AbilityAnnotation & { status: "active"; main: PurposeRole })
  | { status: "linked"; main: PurposeRole; parent: string }
  | {
      status: "retired";
      lastBuild?: string;
      replacement?: string;
      note: string;
    }
  | { status: "talent"; tags: readonly PurposeTag[] }
  | { status: "slot" | "unverified" | "external" };

export type ActivePurpose = Extract<AbilityPurpose, { status: "active" }>;

export function activePurpose(entry: AbilityAnnotation): ActivePurpose {
  const main = PURPOSE_TAGS[entry.tags[0]]?.role;
  if (!main) throw new Error("Expected one principal effect");
  return { ...entry, status: "active", main };
}

export function conditionMet(
  condition: Condition,
  selected: ReadonlySet<Requirement>,
): boolean {
  return (
    (!condition.requires ||
      condition.requires.every((key) => selected.has(key))) &&
    !condition.excludes?.some(
      (key) =>
        selected.has(key) ||
        (key.startsWith("facet:") &&
          ![...selected].some((choice) => choice.startsWith("facet:"))),
    )
  );
}

/** A branch can replace a base effect. It cannot remove another branch's contribution. */
export function resolveEffects(
  ability: ActivePurpose,
  selected: ReadonlySet<Requirement>,
): EffectSet | null {
  if (!conditionMet(ability, selected)) return null;
  if (ability.facets || selected.size) {
    const chosen = [...selected].filter((key) => key.startsWith("facet:"));
    if (
      ability.facets
        ? chosen.length !== 1 || !ability.facets.includes(chosen[0].slice(6))
        : chosen.length
    )
      return null;
  }
  const branches = ability.branches?.filter((branch) =>
    conditionMet(branch, selected),
  );
  if (!branches?.length) return ability;
  const excluded = new Set(branches.flatMap((branch) => branch.remove ?? []));
  return {
    tags: [
      ...new Set([
        ...ability.tags.filter((tag) => !excluded.has(tag)),
        ...branches.flatMap((branch) => branch.tags),
      ]),
    ],
    buildings: [
      ...new Set([
        ...(ability.buildings ?? []),
        ...branches.flatMap((branch) => branch.buildings ?? []),
      ]),
    ],
    wave: !!ability.wave || branches.some((branch) => branch.wave),
  };
}

export function* legalConfigurations(
  ability: ActivePurpose,
  scope: PurposeScope,
): Generator<ReadonlySet<Requirement>> {
  // Only combinations referenced by this spell matter. A facet must be present in
  // this release's options. An orphaned facet condition can never become true.
  const facets = ability.facets ?? [null];
  const states: Requirement[][] = [[]];
  if (scope === "upgraded") {
    const keys = new Set<Requirement>();
    for (const row of [
      ability,
      ...(ability.branches ?? []),
      ...(ability.events ?? []),
    ]) {
      for (const key of [...(row.requires ?? []), ...(row.excludes ?? [])]) {
        if (!key.startsWith("facet:")) keys.add(key);
      }
    }
    for (const key of keys)
      states.push(...states.map((state) => [...state, key]));
  } else {
    if (scope === "both" || scope === "scepter") states[0].push("scepter");
    if (scope === "both" || scope === "shard") states[0].push("shard");
  }
  for (const facet of facets) {
    for (const state of states) {
      const selected = new Set(state);
      if (facet) selected.add(`facet:${facet}`);
      if (conditionMet(ability, selected)) yield selected;
    }
  }
}
