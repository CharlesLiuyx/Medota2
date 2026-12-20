import { expect, it, describe } from "vitest";
import {
  getPurposeIndex,
  PURPOSE_RELEASES,
  indexDigest,
} from "@/data/ability-purposes";
import { applyChanges } from "@/data/ability-purposes/definitions";
import { BASELINE_REVIEWS } from "@/data/ability-purposes/reviews/baseline";
import {
  DEFAULT_PURPOSE,
  matchPurpose,
  type PurposeFilter,
} from "@/domain/ability-purpose/filter";
import {
  activePurpose,
  legalConfigurations,
  resolveEffects,
  type AbilityPurpose,
} from "@/domain/ability-purpose/model";
import {
  PURPOSE_TAGS,
  PURPOSE_KEYS,
  ROLE_KEYS,
  TAG_BY_ID,
} from "@/domain/ability-purpose/taxonomy";
import { rankStrength, strengthScore } from "@/domain/ability-purpose/strength";
import {
  parseAbilityFilters,
  canonicalAbilityQuery,
} from "@/server/services/ability-filters";

const versions = PURPOSE_RELEASES.slice(0, 4);
const [initial, old, reworked, current] = versions.map((r) =>
  getPurposeIndex(r)!,
);
const match = (id: string, options: Partial<PurposeFilter>, index = current) =>
  matchPurpose(index.get(id), { ...DEFAULT_PURPOSE, ...options });
const eligible = (options: Partial<PurposeFilter>) =>
  [...current].filter(([id]) => match(id, options));

describe("complete, source-bound purpose indexes", () => {
  it("freezes the eight roles, 165 IDs and each release independently", () => {
    expect(ROLE_KEYS).toHaveLength(8);
    expect(TAG_BY_ID.size).toBe(PURPOSE_KEYS.length);
    expect([...TAG_BY_ID.keys()].slice(0, 165)).toEqual(
      Array.from(
        { length: 165 },
        (_, i) => "tag." + String(i + 1).padStart(4, "0"),
      ),
    );
    for (const [pos, version] of versions.entries()) {
      const index = getPurposeIndex(version)!;
      expect(indexDigest(index)).toBe(BASELINE_REVIEWS[pos].indexSha256);
      const active = [...index.values()].filter((a) => a.status === "active");
      expect(active).toHaveLength([743, 743, 745, 752][pos]);
      for (const ability of active) {
        expect(PURPOSE_TAGS[ability.tags[0]].role).toBe(ability.main);
        expect(ROLE_KEYS).toContain(ability.main);
        expect(new Set(ability.tags).size).toBe(ability.tags.length);
        expect(
          [...legalConfigurations(ability, "upgraded")].length,
        ).toBeGreaterThan(0);
      }
    }
    expect(eligible({})).toHaveLength(677);
    expect(eligible({ scope: "upgraded" })).toHaveLength(752);
    expect(
      ROLE_KEYS.map(
        (role) =>
          eligible({ roles: [role], primary: true, scope: "upgraded" }).length,
      ),
    ).toEqual([201, 196, 93, 80, 22, 40, 103, 17]);
    expect(
      getPurposeIndex({ ...versions[3], clientVersion: "7020" }),
    ).toBeUndefined();
    expect(
      getPurposeIndex({
        ...versions[3],
        sourceCommit: versions[0].sourceCommit,
      }),
    ).toBeUndefined();
    expect(
      getPurposeIndex({
        ...versions[3],
        datasetVersionId: versions[2].datasetVersionId,
      }),
    ).toBeUndefined();
  });
  it("propagates a reworked parent's color without carrying over deleted definitions", () => {
    const first = applyChanges(new Map(), {
      main: { tags: ["pull"] },
      stop: { parent: "main" },
    });
    const second = applyChanges(first, { main: { tags: ["heal"] } });
    expect(second.get("stop")).toEqual({
      status: "linked",
      main: "protect",
      parent: "main",
    });
    expect(first.get("stop")).toMatchObject({ main: "disable" });
    expect(() => applyChanges(first, { main: null })).toThrow("Missing parent");
    expect(applyChanges(first, { main: null, stop: null }).size).toBe(0);
    expect(current.get("bex_shriek_stop")).toMatchObject({
      status: "linked",
      main: "damage",
      parent: "bex_shriek",
    });
    expect(match("bex_shriek_stop", { roles: ["damage"] })).toBeNull();
    expect(initial.has("bex_shriek")).toBe(false);
  });
  it("never reactivates old grants, unknowns or deprecated facets", () => {
    expect(
      match("beastmaster_drums_of_slom", { scope: "scepter" }, old),
    ).toBeTruthy();
    expect(
      match("beastmaster_drums_of_slom", { scope: "upgraded" }),
    ).toBeNull();
    expect(current.get("beastmaster_drums_of_slom")).toMatchObject({
      status: "retired",
      replacement: "beastmaster_summon_thunderhide",
    });
    expect(current.get("meepo_megameepo_fling")?.status).toBe("retired");
    expect(match("meepo_petrify", { scope: "shard" }, old)).toBeTruthy();
    expect(match("meepo_petrify", { scope: "shard" }, reworked)).toBeNull();
    expect(match("meepo_petrify", { scope: "scepter" })).toBeTruthy();
    expect(
      match("tinker_warp_grenade", { tags: ["root"], scope: "shard" }, old),
    ).toBeTruthy();
    expect(
      match("tinker_warp_grenade", { tags: ["root"], scope: "shard" }),
    ).toBeNull();
    expect(
      match("tinker_warp_grenade", { tags: ["slow"], scope: "upgraded" })?.via,
    ).toEqual(["shard"]);
    expect(eligible({ facet: "removed", scope: "upgraded" })).toHaveLength(0);
    expect(
      [...current.values()].filter((a) => a.status === "unverified"),
    ).toHaveLength(24);
    expect(match("antimage_mana_overload", { scope: "upgraded" })).toBeNull();
    expect(
      match("lone_druid_spirit_bear_fetch", { scope: "shard" }),
    ).toBeTruthy();
  });
});

describe("conditions and causal paths", () => {
  it("keeps a summon, a structure anchor and a caster cost distinct", () => {
    expect(current.get("bex_cosmic_horrors")).toMatchObject({ main: "forces" });
    expect(
      eligible({ tags: ["root"], paths: ["units"] }).map(([id]) => id),
    ).toEqual(["bex_cosmic_horrors"]);
    expect(
      match("bex_cosmic_horrors", {
        tags: ["root"],
        paths: ["units"],
        match: "cast",
      }),
    ).toBeNull();
    expect(
      match("bex_cosmic_horrors", {
        paths: ["siege"],
        match: "cast",
        recipient: "structure",
      }),
    ).toBeTruthy();
    expect(match("bex_cosmic_horrors", { paths: ["direct"] })).toBeNull();
    expect(
      match("bex_eldritch_grasp", {
        paths: ["anchor"],
        tags: ["pull", "reveal"],
        match: "all",
      }),
    ).toBeTruthy();
    expect(
      match("bex_eldritch_grasp", { tags: ["stun", "building"] }),
    ).toBeNull();
    expect(
      match("bex_eldritch_grasp", { paths: ["siege", "defend"] }),
    ).toBeNull();
    expect(
      match("treant_living_armor", { paths: ["defend"], tags: ["building"] }),
    ).toBeTruthy();
    expect(match("bex_shriek", { tags: ["disarm"] })).toBeNull();
    expect(match("tidehunter_anchor_smash", { paths: ["attacks"] })).toBeNull();
    expect(
      match("tidehunter_anchor_smash", {
        paths: ["attacks"],
        scope: "upgraded",
      })?.via,
    ).toEqual(["talent:special_bonus_unique_tidehunter_10"]);
    expect(
      match("snapfire_firesnap_cookie", { roles: ["disable"], tags: ["stun"] }),
    ).toBeTruthy();
    expect(
      match("snapfire_firesnap_cookie", {
        roles: ["disable"],
        tags: ["stun"],
        primary: true,
      }),
    ).toBeNull();
  });
  it("does not join opposite targets or time-separated events", () => {
    expect(
      match("abaddon_death_coil", { tags: ["slow", "heal"], match: "all" }),
    ).toBeTruthy();
    expect(
      match("abaddon_death_coil", { tags: ["slow", "heal"], match: "cast" }),
    ).toBeNull();
    expect(
      match("abaddon_death_coil", { tags: ["heal", "haste"], match: "cast" })
        ?.event?.target,
    ).toBe("ally");
    expect(
      match("abaddon_death_coil", {
        tags: ["slow"],
        match: "cast",
        metric: "heal",
      }),
    ).toBeNull();
    expect(
      match("abaddon_death_coil", {
        tags: ["haste"],
        match: "cast",
        metric: "damage",
      }),
    ).toBeNull();
    expect(
      match("abaddon_death_coil", {
        tags: ["slow"],
        match: "cast",
        metric: "damage",
      })?.event?.target,
    ).toBe("hero");
    expect(
      match("bex_eldritch_grasp", { tags: ["pull", "slow"], match: "cast" }),
    ).toBeNull();
    const shard = {
      scope: "shard",
      tags: ["summon"],
      recipient: "creep",
      match: "cast",
    } as const;
    expect(
      match("enigma_malefice", { ...shard, tags: ["summon"] }, old),
    ).toBeTruthy();
    expect(
      match("enigma_malefice", { ...shard, tags: ["summon"] }, reworked),
    ).toBeNull();
    expect(
      match("enigma_malefice", {
        ...shard,
        tags: ["summon"],
        recipient: "hero",
      }),
    ).toBeTruthy();
    expect(
      match("beastmaster_primal_roar", {
        tags: ["stun", "area"],
        match: "cast",
      }),
    ).toBeNull();
  });
  it("never combines mutually exclusive choices or drops a retired requirement", () => {
    const options = activePurpose({
      tags: ["hit"],
      facets: ["a", "b"],
      branches: [
        { requires: ["facet:a", "shard"], tags: ["heal"] },
        { requires: ["facet:b"], tags: ["slow"], remove: ["hit"] },
      ],
    });
    expect(resolveEffects(options, new Set())).toBeNull();
    expect(resolveEffects(options, new Set(["facet:a", "facet:b"]))).toBeNull();
    expect(
      resolveEffects(options, new Set(["facet:a", "facet:unknown"])),
    ).toBeNull();
    const retired = activePurpose({
      tags: ["hit"],
      branches: [{ excludes: ["facet:a"], tags: ["heal"] }],
    });
    expect(resolveEffects(retired, new Set())?.tags).toEqual(["hit"]);
    expect(resolveEffects(retired, new Set(["facet:b"]))).toBeNull();
    expect(
      matchPurpose(options, {
        ...DEFAULT_PURPOSE,
        scope: "upgraded",
        tags: ["heal", "slow"],
        match: "all",
      }),
    ).toBeNull();
    expect(
      matchPurpose(options, {
        ...DEFAULT_PURPOSE,
        scope: "shard",
        tags: ["heal"],
      })?.via,
    ).toEqual(["shard", "facet:a"]);
    expect(
      matchPurpose(options, { ...DEFAULT_PURPOSE, facet: "b", tags: ["hit"] }),
    ).toBeNull();
    expect(
      matchPurpose(
        { ...options, facets: undefined },
        { ...DEFAULT_PURPOSE, scope: "upgraded", tags: ["heal"] },
      ),
    ).toBeNull();
  });
});

describe("comparable rankings and URLs", () => {
  it("reproduces three stun leaders and tie ranks, without filling missing slots with zeros", () => {
    const base = eligible({});
    const result = rankStrength(base, "stun", 4);
    expect(result.ranks.values().next().value).toMatchObject({
      rank: 1,
      value: 2.5,
    });
    expect(result.groupCounts.ranked).toBe(24);
    expect(Object.values(result.groupCounts).reduce((a, b) => a + b, 0)).toBe(
      677,
    );
    expect([...result.ranks.keys()][0]).toBe("gyrocopter_homing_missile");
    expect([...rankStrength(base, "stunCooldown", "max").ranks.keys()][0]).toBe(
      "lina_light_strike_array",
    );
    expect([...rankStrength(base, "stunMana", "max").ranks.keys()][0]).toBe(
      "dragon_knight_dragon_tail",
    );
    const area = eligible({ tags: ["stun", "area"], match: "all" });
    expect(area).toHaveLength(41);
    expect(rankStrength(area, "stun", 4).groupCounts).toMatchObject({
      ranked: 16,
      sample: 25,
    });
    const mock = (n: number) =>
      activePurpose({
        tags: ["stun"],
        strength: {
          stun: { field: "time", hit: "test", values: [n], mana: [0] },
        },
      });
    const cohort: Array<[string, AbilityPurpose | undefined]> = [
      ["b", mock(2)],
      ["c", mock(0)],
      ["a", mock(2)],
      ["d", undefined],
    ];
    expect(
      [...rankStrength(cohort, "stun", 1).ranks].map(([k, r]) => [
        k,
        r.rank,
        r.value,
      ]),
    ).toEqual([
      ["a", 1, 2],
      ["b", 1, 2],
      ["c", 3, 0],
    ]);
    expect(rankStrength(cohort, "stunMana", 1).groupCounts).toMatchObject({
      ranked: 0,
      effect: 1,
      divisor: 3,
    });
    expect(rankStrength(cohort, "stun", 2).groupCounts.level).toBe(3);
  });
  it("uses per-release inputs, per-ability max levels and structure multipliers", () => {
    expect(
      strengthScore(old.get("nyx_assassin_impale"), "stun", 1)?.value,
    ).toBe(1.1);
    expect(
      strengthScore(reworked.get("nyx_assassin_impale"), "stun", 1)?.value,
    ).toBe(1.25);
    expect(
      strengthScore(current.get("techies_land_mines"), "structure", 4),
    ).toBeNull();
    expect(
      strengthScore(current.get("techies_land_mines"), "structure", "max"),
    ).toMatchObject({ value: 210, level: 3 });
    expect(
      strengthScore(current.get("tiny_toss"), "structure", 4)?.value,
    ).toBeCloseTo(118.8);
    expect(
      strengthScore(current.get("pugna_nether_blast"), "structure", 4)?.value,
    ).toBe(208);
  });
  it("canonicalizes repeated keys, rejects incompatible views and preserves expired facet links", () => {
    const parsed = parseAbilityFilters({
      purpose: ["forces", "damage", "damage"],
      tag: ["tag.0114", "tag.0013"],
      path: "direct",
      match: "cast",
      target: "hero",
      metric: "stun",
      level: "4",
    });
    expect(parsed.errors).toEqual([]);
    expect(canonicalAbilityQuery(parsed.filters)).toBe(
      "purpose=damage&purpose=forces&tag=tag.0013&tag=tag.0114&path=direct&match=cast&target=hero&metric=stun&level=4",
    );
    for (const params of [
      { tag: "unknown" },
      { level: "0" },
      { match: "bad" },
      { scope: "upgraded", metric: "stun" },
      { target: "hero" },
      { metric: ["heal", "damage"] },
    ])
      expect(parseAbilityFilters(params).errors.length).toBeGreaterThan(0);
    expect(
      canonicalAbilityQuery(
        parseAbilityFilters({ facet: "old_option" }).filters,
      ),
    ).toBe("facet=old_option");
  });
});
