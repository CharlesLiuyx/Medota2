import { supportsValueEffects } from "@/domain/attribute-rules";
import {
  heroAbilityLevel,
  normalizeAbilityBuild,
  type HeroAbilityRule,
} from "@/domain/hero-abilities";
import type { HeroTalent } from "@/domain/hero-build";
import type { InventoryCatalog } from "@/domain/hero-inventory";
import {
  inventoryCandidates,
  type InventoryCandidate,
} from "@/domain/inventory-bounds";
import {
  heroStatsAtLevel,
  type HeroStatCalculations,
} from "@/domain/hero-stats";
import {
  statModifierInputs,
  abilityValueRule,
  abilityValueEffects,
  relevantStats,
} from "./ability-value-effects";
import { passiveEffects, projectHeroAbilityStats } from "./hero-ability-stats";
import { requiredUpgrade, upgradeBranch } from "./ability-upgrades";
import type { TooltipAbility } from "./dota";

export type BoundTarget =
  | { hero: Record<string, unknown>; stat: keyof HeroStatCalculations }
  | { source: TooltipAbility; field: string; preview?: "shard" | "scepter" };
export interface BoundContext {
  catalog: InventoryCatalog;
  attackType: string;
  rules: readonly HeroAbilityRule[];
  abilities: readonly TooltipAbility[];
  talents: readonly HeroTalent[];
}
export interface ValueBound {
  value: number;
  level: number;
  skills: { name: string; rank: number }[];
  talents: HeroTalent[];
  inventory: InventoryCandidate;
  branches: string[];
}

function inputsFor(target: BoundTarget, commit: string) {
  if ("field" in target)
    return relevantStats[abilityValueRule(target.source, target.field)].map(
      (s) => "flat:" + s,
    );
  const expr = heroStatsAtLevel(target.hero, 1, commit).calculations[
    target.stat
  ];
  return statModifierInputs(expr, target.stat);
}

function skillRanks(rules: readonly HeroAbilityRule[], required: Set<string>) {
  const groups = new Map<string, HeroAbilityRule>();
  for (const id of required) {
    let rule = rules.find((r) => r.id === id);
    const seen = new Set<string>();
    while (rule?.dependentOn && !seen.has(rule.id)) {
      seen.add(rule.id);
      const parent = rule.dependentOn;
      rule = rules.find((r) => r.id === parent);
    }
    if (rule && !rule.fixed) groups.set(rule.group, rule);
  }
  let ranks: Record<string, number>[] = [{}];
  for (const r of groups.values()) {
    ranks = ranks.flatMap((row) =>
      Array.from({ length: r.maxLevel - r.freeLevel + 1 }, (_, i) => ({
        ...row,
        [r.group]: r.freeLevel + i,
      })),
    );
  }
  return ranks;
}

function cost(p: ValueBound) {
  const s = p.inventory.state;
  return (
    s.slots.filter(Boolean).length +
    s.statuses.length +
    Number(!!s.neutral) +
    Number(!!s.enchantment) +
    p.talents.length +
    p.skills.reduce((n, r) => n + r.rank, 0)
  );
}

// The existing build normalizer is authoritative for point budgets, talent
// tiers and free ranks. Each returned witness is achievable at the shown level.
export function valueBounds(target: BoundTarget, context: BoundContext) {
  const { catalog, attackType, rules, abilities, talents } = context;
  const commit = catalog.source.commit;
  if (!catalog.supported || !supportsValueEffects(commit)) return null;
  const inputs = inputsFor(target, commit);
  const passive = abilities.filter((a) =>
    Object.values(passiveEffects[a.internal_name] ?? {}).some((m) =>
      inputs.includes(m.kind + ":" + m.stat),
    ),
  );
  const required = new Set(passive.map((a) => a.internal_name));
  const bindings = new Set(
    passive.flatMap((a) =>
      a.values.flatMap((v) => v.modifiers?.map((m) => m.key) ?? []),
    ),
  );
  const skill = "source" in target ? target.source : null;
  const root = rules.find((r) => r.id === skill?.internal_name);
  let rankRule = root;
  if ("source" in target) {
    if (!root) return null;
    required.add(root.id);
    const row = target.source.values.find(
      (v) => v.value_key.toLowerCase() === target.field.toLowerCase(),
    );
    for (const m of row?.modifiers ?? []) {
      bindings.add(m.key);
      if (m.key === "levelkey") {
        const id = "invoker_" + String(m.value).replace(/level$/u, "");
        rankRule = rules.find((r) => r.id === id);
        if (!rankRule) return null;
        required.add(id);
      }
    }
  }
  let selections: HeroTalent[][] = [[]];
  for (const talent of talents) {
    if (
      bindings.has(talent.id) ||
      talent.effects.some((m) => inputs.includes(m.kind + ":" + m.stat))
    )
      selections = [...selections, ...selections.map((s) => [...s, talent])];
  }
  const candidates = inventoryCandidates(
    catalog,
    attackType,
    inputs,
    !!skill || passive.length > 0,
  );
  const ranks = skillRanks(rules, required);
  let low: ValueBound | undefined, high: ValueBound | undefined;
  const consider = (point: ValueBound) => {
    const simpler = (prev: ValueBound) =>
      point.level < prev.level ||
      (point.level === prev.level && cost(point) < cost(prev));
    if (
      !low ||
      point.value < low.value ||
      (point.value === low.value && simpler(low))
    )
      low = point;
    if (
      !high ||
      point.value > high.value ||
      (point.value === high.value && simpler(high))
    )
      high = point;
  };
  for (const selected of selections)
    for (const abilityLevels of ranks) {
      const selectedTalents = selected.map((t) => t.id);
      let start = 1;
      while (start <= 30) {
        const build = normalizeAbilityBuild(
          { level: start, abilityLevels, selectedTalents },
          talents,
          rules,
        );
        if (
          build.selectedTalents.length === selected.length &&
          Object.entries(abilityLevels).every(
            ([key, n]) => build.abilityLevels[key] === n,
          )
        )
          break;
        start++;
      }
      if (start > 30) continue;
      const skills = Object.entries(abilityLevels).flatMap(([group, rank]) => {
        const r = rules.find((r) => r.group === group);
        return !r || rank <= r.freeLevel
          ? []
          : [
              {
                name:
                  abilities.find((a) => a.internal_name === r.id)
                    ?.display_name ?? r.id,
                rank,
              },
            ];
      });
      const build = { abilityLevels, selectedTalents };
      const sources = selected.map((t) => ({
        name: t.name,
        id: t.id,
        modifiers: t.effects,
      }));
      for (const inventory of candidates) {
        const { upgrades } = inventory.projection;
        const gate = skill && requiredUpgrade(skill);
        if (gate && !upgrades[gate]) continue;
        if (root && !heroAbilityLevel(build, root, rules, upgrades)) continue;
        const passiveSources = projectHeroAbilityStats(
          passive,
          rules,
          build,
          upgrades,
          commit,
        ).sources;
        const point = {
          inventory,
          talents: selected,
          skills,
          branches: [] as string[],
        };
        if ("source" in target) {
          if (target.preview && !upgrades[target.preview]) continue;
          const rank = rankRule
            ? heroAbilityLevel(build, rankRule, rules, upgrades)
            : 1;
          if (!rank) continue;
          const result = abilityValueEffects(target.source, target.field, {
            commit,
            upgrades,
            talents,
            selected: selectedTalents,
            sources: [
              ...sources,
              ...passiveSources,
              ...inventory.projection.sources,
            ],
          });
          if (!result.values) continue;
          for (const kind of ["scepter", "shard"] as const) {
            const branch = upgradeBranch(target.source, kind);
            if (upgrades[kind] && branch)
              point.branches.push(
                (kind === "scepter" ? "A" : "S") + " #" + branch,
              );
          }
          consider({
            ...point,
            value: result.values[Math.min(rank - 1, result.values.length - 1)],
            level: start,
          });
        } else {
          const modifiers = [
            ...sources.flatMap((t) => t.modifiers),
            ...inventory.projection.modifiers,
            ...passiveSources.flatMap((s) => s.modifiers),
          ];
          for (let level = start; level <= 30; level++) {
            const value = heroStatsAtLevel(
              target.hero,
              level,
              commit,
              modifiers,
            )[target.stat];
            if (value != null) consider({ ...point, value, level });
          }
        }
      }
    }
  return low && high ? { low, high } : null;
}
