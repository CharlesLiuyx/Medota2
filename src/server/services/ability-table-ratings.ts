import {
  resolveEffects,
  type AbilityPurpose,
} from "@/domain/ability-purpose/model";
import { PURPOSE_TAGS, ROLE_KEYS } from "@/domain/ability-purpose/taxonomy";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import {
  calcKey,
  OUTPUT_COLUMNS,
  rateMeasures,
  ratingScore,
  type AbilityCalculation,
  type DamageResult,
  type CalculationKey,
  type Measure,
} from "@/domain/ability-purpose/ratings";
import type {
  ScenarioInfo,
  ScenarioVersion,
} from "@/domain/ability-purpose/benchmark";
import {
  adjustedOutput,
  type OutputInputs,
} from "@/domain/ability-purpose/output";
import {
  IMPACT_AXIS,
  impactValue,
  type Impact,
} from "@/domain/ability-purpose/impact";
import { roleImpact } from "./ability-scenarios/impact";
import { outputInputs } from "./ability-scenarios/output";
import { scenarioDamage, scenarioEffect } from "./ability-scenarios";
import {
  atHeroLevel,
  scenarioInput,
  type SourceFields,
} from "./ability-scenarios/source";
import { catalogNumericValue } from "@/presentation/catalog-table";
import type {
  AbilityStat,
  AbilityStatPart,
} from "@/presentation/ability-table-columns";
import type { CatalogAttributeValues } from "@/presentation/catalog-table-columns";
import { damageSource, resolveDamage } from "./ability-scenarios/mitigation";
import { castDamage } from "./ability-damage";
import { roleMeasures } from "./ability-rating-parameters";

export interface RatingContext {
  levels: Readonly<Record<string, number>>;
  level: StrengthLevel;
  benchmark?: ScenarioVersion;
  sourceCommit?: string;
}
export type { SourceFields };
type SourceParts = ReadonlyMap<AbilityStat, readonly AbilityStatPart[]>;

// Extra ranks in these series follow the base ranks (e.g. wolves may gain two
// more levels). Orb combinations and sequences of ticks are separate axes.
const extraRanks = new Set([
  "brewmaster_primal_split:duration",
  "dragon_knight_elder_dragon_form:bonus_movement_speed",
  "lycan_summon_wolves:wolf_damage",
  "lycan_summon_wolves:wolf_hp",
  "meepo_divided_we_stand:tooltip_clones",
]);
function atLevel(
  raw: string,
  level: number,
  maximum: number,
  owner: string,
  field: string,
) {
  const numbers = catalogNumericValue(raw);
  if (!Array.isArray(numbers)) return;
  if (numbers.length === 1) return numbers[0] as number;
  if (
    numbers.length === maximum ||
    (numbers.length > maximum && extraRanks.has(owner + ":" + field))
  )
    return numbers[level - 1] as number;
}

function missingOutput(damage?: DamageResult) {
  if (!damage) return "damage" as const;
  if (damage.dps === undefined) return "timing" as const;
  if (damage.effectiveDps === undefined) return "damageType" as const;
  return "sample" as const;
}

/** Form each comparison population over the entire pinned catalog. A search,
 * a page boundary or a hidden comparison column must not change the denominator. */
export function addAbilityRatings(
  sources: ReadonlyMap<string, SourceFields>,
  grouped: ReadonlyMap<string, SourceParts>,
  purposes: ReadonlyMap<string, AbilityPurpose>,
  context: RatingContext,
  selected: ReadonlySet<string>,
  values: CatalogAttributeValues["values"],
) {
  const wanted = (column: CalculationKey) => selected.has(calcKey(column));
  const wantsDamageValues = OUTPUT_COLUMNS.some(wanted);
  const roles = ROLE_KEYS.filter(
    (role) =>
      wanted("primary") ||
      wanted(role) ||
      (role === "damage" && wantsDamageValues),
  );
  if (!roles.length) return;
  const write = (
    owner: string,
    column: CalculationKey,
    cell: AbilityCalculation,
  ) => {
    if (wanted(column))
      (values[owner] ??= Object.create(null))[calcKey(column)] = cell;
  };
  const base = new Set<never>();
  for (const role of roles) {
    const samples = new Map<string, Measure[]>();
    const rows = new Map<
      string,
      {
        level: number;
        damage?: DamageResult;
        scenario?: ScenarioInfo;
        output?: OutputInputs;
        impact?: Impact;
      }
    >();
    const score = (owner: string, cell: AbilityCalculation) => {
      write(owner, role, cell);
      const purpose = purposes.get(owner);
      if (purpose?.status === "active" && purpose.main === role)
        write(owner, "primary", cell);
    };
    for (const [owner, purpose] of purposes) {
      if (purpose.status !== "active") continue;
      const hasRole = (tag: keyof typeof PURPOSE_TAGS) =>
        PURPOSE_TAGS[tag].role === role;
      // Only an independent skill's required unlock is part of its benchmark.
      // Optional upgrades, talents and facets never leak into a base calculation.
      const key =
        context.benchmark && purpose.requires?.length === 1
          ? purpose.requires[0]
          : undefined;
      const unlock = key === "scepter" || key === "shard" ? key : undefined;
      const effect = resolveEffects(purpose, unlock ? new Set([unlock]) : base);
      const maximum = context.levels[owner];
      const level = context.level === "max" ? maximum : context.level;
      if (!effect?.tags.some(hasRole) || !maximum || level > maximum) {
        if (
          purpose.tags.some(hasRole) ||
          purpose.branches?.some((b) => b.tags.some(hasRole))
        ) {
          const cell: AbilityCalculation = {
            role,
            reason: effect?.tags.some(hasRole) ? "level" : "base",
          };
          score(owner, cell);
          if (role === "damage") {
            for (const key of OUTPUT_COLUMNS) write(owner, key, cell);
          }
        }
        continue;
      }
      const raw = sources.get(owner);
      const progress = context.benchmark ? new Set<string>() : undefined;
      const numberAtLevel = (field: string, value: string) => {
        const baseValue = atLevel(value, level, maximum, owner, field);
        if (!progress || baseValue === undefined) return baseValue;
        return atHeroLevel(baseValue, raw?.get(field)?.modifiers, progress);
      };
      const read = (field: string, unit?: "percent") => {
        const row = raw?.get(field);
        if (
          !row ||
          (role === "damage" &&
            !unit &&
            (row.displayPercent || row.value.includes("%")))
        )
          return;
        return numberAtLevel(field, row.value);
      };
      const input = context.benchmark
        ? scenarioInput(
            sources,
            context.levels,
            context.level,
            owner,
            context.sourceCommit,
            progress,
          )
        : undefined;
      const explain = (estimate?: {
        note: string;
        formula?: string;
      }): ScenarioInfo | undefined => {
        if (!unlock && !estimate && !progress?.size) return;
        return {
          ...(unlock ? { unlock } : {}),
          ...(estimate
            ? { note: estimate.note, formula: estimate.formula }
            : {}),
          ...(progress?.size ? { progression: [...progress] } : {}),
        };
      };
      if (role === "damage") {
        const source = damageSource(owner, sources);
        const benchmark =
          input && context.benchmark
            ? scenarioDamage(owner, context.benchmark, input, source?.type)
            : undefined;
        const amount = benchmark?.damage ?? castDamage(owner, read);
        const damage = amount && resolveDamage(amount, source);
        const scenario = explain(benchmark);
        const detail = {
          role,
          level,
          damage,
          ...(scenario ? { scenario } : {}),
        };

        for (const key of OUTPUT_COLUMNS) {
          const value = key === "totalDamage" ? damage?.total : damage?.[key];
          write(
            owner,
            key,
            value === undefined
              ? { role, reason: missingOutput(damage) }
              : { ...detail, value },
          );
        }
        // A missing cost or targeting rule blocks only the score. Requests
        // for raw measurements never need to build the comparison index.
        if (!wanted(role) && !wanted("primary")) continue;
        if (damage?.effectiveDps === undefined) {
          score(owner, { role, reason: missingOutput(damage) });
          continue;
        }
        const readOutput =
          input ??
          scenarioInput(
            sources,
            context.levels,
            context.level,
            owner,
            context.sourceCommit,
            undefined,
            false,
          );
        const output = outputInputs(
          owner,
          readOutput,
          sources,
          level,
          benchmark?.triggerSeconds,
        );
        if (typeof output === "string") {
          score(owner, { role, reason: output });
          continue;
        }
        rows.set(owner, {
          level,
          damage,
          scenario: explain(benchmark),
          output,
        });
        samples.set(owner, [
          {
            axis: "adjustedOutput",
            value: adjustedOutput(damage.effectiveDps, output),
          },
        ]);
      } else {
        const estimate =
          input && context.benchmark
            ? scenarioEffect(owner, role, context.benchmark, level, input)
            : undefined;
        if (estimate?.inactive) {
          score(owner, { role, reason: "inactive" });
          continue;
        }
        const measures = roleMeasures(
          owner,
          role,
          grouped.get(owner) ?? new Map(),
          read,
          (part) =>
            raw?.get(part.field)
              ? numberAtLevel(part.field, part.value)
              : undefined,
        );
        // A reviewed conditional value replaces its raw cap on that axis.
        // A maximum stun at 1,500 range is not a stun at 600 range.
        const combined = estimate
          ? [
              ...measures.filter(
                (m) =>
                  estimate.replaces !== m.axis &&
                  !estimate.measures.some((e) => e.axis === m.axis),
              ),
              ...estimate.measures,
            ]
          : measures;
        if (!combined.length) {
          score(owner, { role, reason: "sample" });
          continue;
        }
        const impact = roleImpact({
          owner,
          role,
          level,
          sources,
          measures: combined,
          tags: effect.tags,
          standard: !!context.benchmark,
          read:
            input ??
            scenarioInput(
              sources,
              context.levels,
              context.level,
              owner,
              context.sourceCommit,
              undefined,
              false,
            ),
        });
        if (typeof impact === "string") {
          score(owner, { role, reason: impact });
          continue;
        }
        const scenario = explain(estimate);
        rows.set(owner, { level, scenario, impact });
        samples.set(owner, [
          { axis: IMPACT_AXIS[role], value: impactValue(impact) },
        ]);
      }
    }
    if (!wanted(role) && !wanted("primary")) continue;
    const rated = rateMeasures(samples);
    for (const [owner, { level, damage, scenario, output, impact }] of rows) {
      const factors = rated.get(owner) ?? [];
      const value = ratingScore(factors);
      if (value === null) {
        score(owner, {
          role,
          reason: role === "damage" ? missingOutput(damage) : "sample",
        });
      } else {
        score(owner, {
          role,
          level,
          value,
          factors,
          ...(damage ? { damage } : {}),
          ...(output ? { output } : {}),
          ...(impact ? { impact } : {}),
          ...(scenario ? { scenario } : {}),
        });
      }
    }
  }
}
