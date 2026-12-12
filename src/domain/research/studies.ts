import { z } from "zod";
import { physicalDamageMultiplier } from "../attribute-mechanics";
import { heroStatsAtLevel, expressionDependencies } from "../hero-stats";
import { pathLength, type Position } from "../map/routing";
import { timeline, type Rule } from "./timeline";

export interface CatalogEvidence {
  release: string;
  patch: string | null;
  catalog: string;
  client_version: string;
  source_repository: string;
  source_commit: string;
  source_path: string;
  imported_at: string;
  importer_version: string;
  schema_version: string;
}
export type HeroInput = import("../hero-stats").HeroStatRow;
export type Landmark = Position & {
  id: string;
  kind: "tower" | "rune" | "fountain" | "gate";
  team: string;
};
export type MapInput = {
  id: string;
  revision: string;
  client: string | null;
  points: Landmark[];
};

const choice = z.strictObject({
  strength: z.int().min(0).max(200),
  agility: z.int().min(0).max(200),
  speed: z.int().min(0).max(450),
  delay: z.int().min(0).max(300),
});
export const question = z.strictObject({
  hero: z.string().min(1),
  level: z.int().min(1).max(30),
  route: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("manual"),
      distance: z.int().min(1).max(100000),
    }),
    z.strictObject({
      kind: z.literal("straight"),
      from: z.string(),
      to: z.string(),
      revision: z.string(),
    }),
  ]),
  deadline: z.int().min(1).max(3600),
  reaction: z.int().min(1).max(300).nullable(),
  A: choice,
  B: choice,
});
export type Question = z.infer<typeof question>;
export type Choice = z.infer<typeof choice>;
export function defaults(hero: string): Question {
  const baseline = { strength: 0, agility: 0, speed: 0, delay: 0 };
  return {
    hero,
    level: 10,
    route: { kind: "manual", distance: 3000 },
    deadline: 10,
    reaction: 5,
    A: { ...baseline, strength: 10 },
    B: { ...baseline, speed: 50 },
  };
}

export function routeEvidence(route: Question["route"], map: MapInput | null) {
  if (route.kind === "manual") return route;
  if (!map || map.revision !== route.revision)
    throw new Error("Map revision mismatch");
  const from = map.points.find((p) => p.id === route.from),
    to = map.points.find((p) => p.id === route.to);
  if (!from || !to) throw new Error("Missing landmark");
  const distance = pathLength([from, to]);
  if (!(distance > 0 && Number.isFinite(distance)))
    throw new Error("Invalid distance");
  return {
    kind: route.kind,
    map: map.id,
    client: map.client,
    revision: map.revision,
    from,
    to,
    distance,
  };
}

// This projection can be studied independently of any subsequent action.
export function projectHero(
  hero: HeroInput,
  level: number,
  commit: string,
  option: Choice,
) {
  const result = heroStatsAtLevel(hero, level, commit, [
    { kind: "flat", stat: "strength", amount: option.strength },
    { kind: "flat", stat: "agility", amount: option.agility },
    { kind: "flat", stat: "movementSpeed", amount: option.speed },
  ]);
  const { health, armor, movementSpeed } = result;
  const fields = ["health", "armor", "movementSpeed"] as const;
  const dependencies = Object.fromEntries(
    fields.map((k) => [k, expressionDependencies(result.calculations[k])]),
  );
  return {
    supported: result.supported,
    health: result.supported ? health : null,
    armor: result.supported ? armor : null,
    speed: result.supported ? movementSpeed : null,
    physicalBudget:
      result.supported && health !== null && armor !== null
        ? health / physicalDamageMultiplier(armor)
        : null,
    dependencies,
  };
}

type Travel = {
  distance: number;
  speed: number | null;
  departed: number | null;
  seen: number | null;
  arrived: number | null;
  blocked: number | null;
  expired: boolean;
};
type Action =
  | { kind: "depart"; speed: number }
  | { kind: "seen" | "arrive" | "block" | "expire" };
type TravelRule = Rule<Travel, Action>;
const movement: TravelRule = {
  revision: "constant-speed/1",
  apply(state, event, at) {
    if (event.kind === "arrive") return { patch: { arrived: at } };
    if (event.kind !== "depart") return;
    const duration = Math.max(
      2,
      Math.ceil((1000 * state.distance) / event.speed),
    );
    return {
      patch: { departed: at, speed: event.speed },
      schedule: [
        { at: at + Math.ceil(duration / 2), event: { kind: "seen" } },
        { at: at + duration, event: { kind: "arrive" } },
      ],
    };
  },
};

// The decision maker receives only the sighting, never the hidden arrival time.
export type ResponsePolicy = {
  revision: string;
  decide: (observation: { seenAt: number }) => number | null;
};
export function travelTimeline(policy: ResponsePolicy) {
  const response: TravelRule = {
    revision: policy.revision,
    apply(_state, event, at) {
      if (event.kind !== "seen") return;
      const blockAt = policy.decide({ seenAt: at });
      return {
        patch: { seen: at },
        schedule:
          blockAt === null ? [] : [{ at: blockAt, event: { kind: "block" } }],
      };
    },
  };
  return timeline<Travel, Action>([
    movement,
    response,
    {
      revision: "objective-window/1",
      apply(_state, event, at) {
        if (event.kind === "block") return { patch: { blocked: at } };
        if (event.kind === "expire") return { patch: { expired: true } };
      },
    },
  ]);
}

export function compare(
  input: Question,
  hero: HeroInput,
  catalog: CatalogEvidence,
  map: MapInput | null,
) {
  const q = question.parse(input);
  if (q.hero !== hero.internal_name) throw new Error("Hero identity mismatch");
  if (q.route.kind === "straight" && map?.client !== catalog.client_version)
    throw new Error("Map build mismatch");
  const route = routeEvidence(q.route, map);
  const reaction = q.reaction;
  const clock = travelTimeline({
    revision:
      reaction === null
        ? "ignore/1"
        : "react-after-sighting/1@" + reaction + "s",
    decide: ({ seenAt }) =>
      reaction === null ? null : seenAt + reaction * 1000,
  });
  const deadline = q.deadline * 1000;
  const common = clock.start(
    {
      distance: route.distance,
      speed: null,
      departed: null,
      seen: null,
      arrived: null,
      blocked: null,
      expired: false,
    },
    [{ at: deadline, event: { kind: "expire" } }],
  );
  function branch(name: "A" | "B") {
    const option = q[name];
    const stats = projectHero(hero, q.level, catalog.source_commit, option);
    if (stats.speed === null) return { stats, run: null, margin: null };
    const run = clock.advance(
      clock.fork(common, name, [
        {
          at: option.delay * 1000,
          event: { kind: "depart", speed: stats.speed },
        },
      ]),
    );
    const { blocked, arrived } = run.state;
    return {
      stats,
      run,
      margin:
        arrived === null
          ? null
          : Math.min(deadline, blocked ?? deadline) - arrived,
    };
  }
  const { name: displayName, ...base } = hero;
  void displayName;
  return {
    schema: "medota2.research/1",
    catalog,
    base,
    route,
    input: q,
    assumptions: {
      mode: "standard",
      time: "relative-ms",
      visibility: "halfway",
      randomness: "none",
      verdict: "local-only",
    },
    models: {
      hero: "catalog-stats/1",
      physicalBudget: "armor-estimate/1",
      travel: common.rules,
    },
    A: branch("A"),
    B: branch("B"),
  };
}
export type Report = ReturnType<typeof compare>;
