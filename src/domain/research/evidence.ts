import { z } from "zod";
import {
  type Report,
  question,
  compare,
  type HeroInput,
  type CatalogEvidence,
  type MapInput,
} from "./studies";

const label = z.string().trim().min(1).max(500);
const sample = z
  .strictObject({
    branch: z.enum(["A", "B"]),
    conditions: question,
    source: z.enum(["experiment", "replay"]),
    reference: label,
    perspective: label,
    client: label,
    mode: label,
    health: z.number().positive().nullable(),
    armor: z.number().nullable(),
    speed: z.number().positive().nullable(),
    seenMs: z.int().nonnegative().nullable(),
    arrivalMs: z.int().nonnegative().nullable(),
  })
  .refine((s) =>
    [s.health, s.armor, s.speed, s.seenMs, s.arrivalMs].some((v) => v !== null),
  )
  .refine(
    (s) => s.seenMs === null || s.arrivalMs === null || s.seenMs <= s.arrivalMs,
  );
export type Sample = z.infer<typeof sample>;

export function measure(report: Report, observation: Sample) {
  const actual = sample.parse(observation);
  if (
    !same(actual.conditions, report.input) ||
    actual.client !== report.catalog.client_version ||
    actual.mode !== report.assumptions.mode
  )
    throw new Error("Incompatible observation");
  const { stats, run } = report[actual.branch];
  // Panel readings are taken at t=0. Both event offsets use the study clock.
  const prediction = {
    health: stats.health,
    armor: stats.armor,
    speed: stats.speed,
    seenMs: run?.state.seen ?? null,
    arrivalMs: run?.state.arrived ?? null,
  };
  const checks = (Object.keys(prediction) as (keyof typeof prediction)[]).map(
    (field) => {
      const expected = prediction[field],
        observed = actual[field];
      return {
        field,
        expected,
        observed,
        difference:
          expected === null || observed === null ? null : observed - expected,
      };
    },
  );
  return {
    actual,
    checks,
    firstDifference:
      checks.find((c) => c.difference !== null && c.difference !== 0)?.field ??
      null,
  };
}

export function observationForm(report: Report) {
  return {
    conditions: report.input,
    branch: "A",
    source: "experiment",
    reference: "",
    perspective: "",
    client: report.catalog.client_version,
    mode: report.assumptions.mode,
    health: null,
    armor: null,
    speed: null,
    seenMs: null,
    arrivalMs: null,
  };
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(
      ([k, v]) => Object.hasOwn(b, k) && same(v, Reflect.get(b, k)),
    )
  );
}

// The file supplies inputs and attributed observations only. Never trust
// serialized predictions, derived margins, or event handlers.
export function reproduce(
  raw: unknown,
  heroes: HeroInput[],
  catalog: CatalogEvidence,
  map: MapInput | null,
) {
  const file = z
    .object({
      schema: z.literal("medota2.research/1"),
      input: question,
      catalog: z.unknown(),
      base: z.unknown(),
      route: z.unknown(),
      models: z.unknown(),
      assumptions: z.unknown(),
      observations: z.array(sample).max(100),
    })
    .parse(raw);
  const hero = heroes.find((h) => h.internal_name === file.input.hero);
  if (!hero) throw new Error("Unknown hero");
  const result = compare(file.input, hero, catalog, map);
  for (const k of [
    "catalog",
    "base",
    "route",
    "models",
    "assumptions",
  ] as const)
    if (!same(file[k], result[k])) throw new Error("Incompatible study: " + k);
  return {
    result,
    observations: file.observations.map((s) => measure(result, s)),
  };
}
