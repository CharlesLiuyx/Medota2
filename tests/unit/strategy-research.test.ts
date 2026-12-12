import { describe, it, expect } from "vitest";
import {
  attributeRules,
  supportsHeroModifiers,
} from "@/domain/attribute-rules";
import { attributeFormula } from "@/domain/attribute-mechanics";
import { attributeId } from "@/domain/attributes";
import { heroStatsAtLevel } from "@/domain/hero-stats";
import initial from "@/data/patch-notes/7.42.manifest.json";
import update from "@/data/patch-notes/7.42a.manifest.json";
import { timeline } from "@/domain/research/timeline";
import {
  compare,
  defaults,
  travelTimeline,
  type CatalogEvidence,
} from "@/domain/research/studies";
import { reproduce, observationForm } from "@/domain/research/evidence";
import { withRelease } from "@/domain/releases";

const catalog: CatalogEvidence = {
  release: "c:example",
  patch: "7.41f",
  catalog: "example",
  client_version: "6944",
  source_commit: "f4c45719314754567cb4ef4fe343bbc790a311f4",
  source_repository: "fixture",
  source_path: "scripts/npc/npc_heroes.txt",
  imported_at: "2026-01-01",
  importer_version: "test",
  schema_version: "test",
};
const hero = {
  internal_name: "fixture",
  name: "Fixture",
  base_strength: 20,
  strength_gain: 0,
  base_agility: 25,
  agility_gain: 0,
  movement_speed: 300,
  base_health: 100,
  base_armor: 1,
};
const input = defaults(hero.internal_name);

describe("versioned studies", () => {
  it("shares the hero calculation, forks the same clock and preserves simultaneous events", () => {
    const { A, B } = compare(input, hero, catalog, null);
    expect(A.stats).toMatchObject({ health: 760, armor: 5, speed: 300 });
    expect(A.stats.physicalBudget).toBeCloseTo(988);
    expect(A.stats.dependencies.armor).toContain("base_agility");
    expect(A.run?.state).toMatchObject({
      seen: 5000,
      arrived: 10000,
      blocked: 10000,
      expired: true,
    });
    expect(A.margin).toBe(0);
    expect(B.run?.state.arrived).toBe(8572);
    expect(B.margin).toBe(714);
    const delayed = { ...input, B: { ...input.B, delay: 2 } };
    expect(compare(delayed, hero, catalog, null).B.margin).toBe(-572);
    expect(
      compare({ ...input, reaction: null }, hero, catalog, null).B.margin,
    ).toBe(1428);
    expect(
      compare({ ...input, reaction: 4 }, hero, catalog, null).B.margin,
    ).toBe(-286);
  });
  it("requires the right source and keeps independent results when travel is unknown", () => {
    expect(withRelease("/research?lang=en", "c:test")).toBe(
      "/research?lang=en&release=c%3Atest",
    );
    const missing = compare(
      input,
      { ...hero, movement_speed: null },
      catalog,
      null,
    );
    expect(missing.A.run).toBeNull();
    expect(missing.A.stats.health).toBe(760);
    const other = compare(
      input,
      hero,
      { ...catalog, source_commit: "unknown" },
      null,
    );
    expect(other.A.stats.health).toBeNull();
    expect(other.B.margin).toBeNull();
    expect(() =>
      compare({ ...input, level: 31 }, hero, catalog, null),
    ).toThrow();
  });
  it("uses map geometry only under the selected revision", () => {
    const point = { kind: "rune" as const, team: "neutral" };
    const map = {
      id: "map",
      revision: "one",
      client: "6944",
      points: [
        { ...point, id: "start", x: 0, y: 0 },
        { ...point, id: "target", x: 300, y: 400 },
      ],
    };
    const q = {
      ...input,
      route: {
        kind: "straight" as const,
        from: "start",
        to: "target",
        revision: "one",
      },
    };
    expect(compare(q, hero, catalog, map).route.distance).toBe(500);
    expect(() =>
      compare(q, hero, catalog, { ...map, revision: "two" }),
    ).toThrow();
  });
  it("recalculates untrusted projections and distinguishes missing, mismatched and divergent measurements", () => {
    const report = compare(input, hero, catalog, null);
    const record = {
      ...observationForm(report),
      reference: "synthetic case 1",
      perspective: "observer",
      speed: 300,
      seenMs: 5001,
      arrivalMs: 9999,
    };
    const file = { ...report, A: null, observations: [record] };
    const { result, observations } = reproduce(
      JSON.parse(JSON.stringify(file)),
      [hero],
      catalog,
      null,
    );
    expect(result).toEqual(report);
    expect(observations[0].firstDifference).toBe("seenMs");
    expect(observations[0].checks.map((c) => c.difference)).toEqual([
      null,
      null,
      0,
      1,
      -1,
    ]);
    for (const override of [
      { client: "6918" },
      { mode: "other" },
      { conditions: { ...input, level: 2 } },
      { reference: "" },
      { arrivalMs: 2 },
    ]) {
      expect(() =>
        reproduce(
          { ...file, observations: [{ ...record, ...override }] },
          [hero],
          catalog,
          null,
        ),
      ).toThrow();
    }
    expect(() =>
      reproduce(file, [{ ...hero, base_strength: 30 }], catalog, null),
    ).toThrow();
    expect(() =>
      reproduce(file, [hero], { ...catalog, client_version: "6918" }, null),
    ).toThrow();
  });
});

describe("independent event rules", () => {
  it("restores pending feedback after a checkpoint and isolates decision inputs", () => {
    const clock = travelTimeline({
      revision: "test/1",
      decide(view) {
        expect(view).toEqual({ seenAt: 5000 });
        return view.seenAt + 2000;
      },
    });
    const initial = clock.start(
      {
        distance: 3000,
        speed: null,
        departed: null,
        seen: null,
        arrived: null,
        blocked: null,
        expired: false,
      },
      [{ at: 0, event: { kind: "depart", speed: 300 } }],
    );
    const mid = clock.advance(initial, 5000);
    expect(mid.pending.find((p) => p.event.kind === "block")?.cause).toBe(
      mid.history.at(-1)?.id,
    );
    expect(clock.advance(JSON.parse(JSON.stringify(mid)))).toEqual(
      clock.advance(initial),
    );
    expect(initial.history).toHaveLength(0);
    expect(() =>
      clock.fork(mid, "late", [{ at: 5000, event: { kind: "expire" } }]),
    ).toThrow();
    expect(() =>
      travelTimeline({ revision: "other", decide: () => null }).advance(mid),
    ).toThrow();
  });
  it("can branch a draft at a pick, reject illegal picks and detect concurrent edits", () => {
    const draft = timeline<{ pool: string[]; picks: string[] }, string>([
      {
        revision: "draft/1",
        apply({ pool, picks }, id) {
          if (!pool.includes(id)) throw new Error("Unavailable");
          return {
            patch: {
              pool: pool.filter((h) => h !== id),
              picks: [...picks, id],
            },
          };
        },
      },
    ]);
    const base = draft.advance(
      draft.start({ pool: ["a", "b", "c"], picks: [] }, [
        { at: 0, event: "a" },
      ]),
    );
    const pick = (event: string) => ({ at: 1, event });
    expect(
      draft.advance(draft.fork(base, "first", [pick("b")])).state.pool,
    ).toEqual(["c"]);
    expect(
      draft.advance(draft.fork(base, "second", [pick("c")])).state.pool,
    ).toEqual(["b"]);
    expect(base.state.picks).toEqual(["a"]);
    expect(() =>
      draft.advance(draft.fork(base, "illegal", [pick("a")])),
    ).toThrow("Unavailable");
    expect(() =>
      draft.advance(draft.fork(base, "conflict", [pick("b"), pick("c")])),
    ).toThrow("Concurrent writes");
  });
});

it("replays 7028 Bex & Bogg with the matching coefficients and keeps previous studies reproducible", () => {
  const bex = {
    ...hero,
    internal_name: "npc_dota_hero_bex",
    base_health: 200,
    strength_gain: 2.4,
    base_agility: 18,
    agility_gain: 2.2,
    base_intelligence: 26,
    intelligence_gain: 3.6,
    base_mana: 75,
    base_armor: -1,
    magic_resistance: 25,
    movement_speed: 295,
  };
  const source = update.source_commit;
  const next = {
    ...catalog,
    patch: update.patch,
    client_version: update.client_version,
    source_commit: source,
  };
  expect(heroStatsAtLevel(bex, 1, source)).toMatchObject({
    health: 600,
    mana: 387,
    armor: 1.88,
    magicResistance: 28.25,
  });
  const { A, B } = compare(defaults(bex.internal_name), bex, next, null);
  expect([A.stats.health, B.stats.health]).toEqual([1232, 1032]);
  expect(attributeFormula("strength", source)?.expression).toContain(
    "20 × ΔSTR",
  );
  expect(attributeFormula("intelligence", source)?.expression).toContain(
    "0.125 × ΔINT",
  );
  expect(attributeRules(catalog.source_commit)).toMatchObject({
    healthPerStrength: 22,
    resistancePerIntelligence: 0.1,
  });
  expect(attributeRules(initial.source_commit)).toMatchObject({
    healthPerStrength: 20,
    resistancePerIntelligence: 0.125,
  });
  expect(attributeRules("6993")).toBeNull();
  expect(attributeRules("7028")).toBeNull();
  expect(supportsHeroModifiers(source)).toBe(false);
  expect(attributeId("ability", "test", "potency", "%额外物品威力：")).toBe(
    "item-potency",
  );
  expect(attributeId("ability", "test", "potency")).not.toBe("item-potency");
  expect(new Set(update.subjects.heroIds).size).toBe(40);
  expect(update.subjects.items).toContainEqual({ id: 160, name: "item_skadi" });
});
