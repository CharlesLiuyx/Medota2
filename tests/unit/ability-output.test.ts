import { describe, expect, it } from "vitest";
import { getPurposeIndex, PURPOSE_RELEASES } from "@/data/ability-purposes";
import { resolveEffects } from "@/domain/ability-purpose/model";
import { PURPOSE_TAGS } from "@/domain/ability-purpose/taxonomy";
import {
  adjustedOutput,
  outputFactors,
  type OutputInputs,
} from "@/domain/ability-purpose/output";
import { rateMeasures } from "@/domain/ability-purpose/ratings";
import { deliveries } from "@/server/services/ability-scenarios/output-delivery";
import { outputInputs } from "@/server/services/ability-scenarios/output";
import {
  scenarioInput,
  type SourceFields,
} from "@/server/services/ability-scenarios/source";
import type { AttributeRelation } from "@/domain/attributes";

const standard: OutputInputs = {
  interval: 12,
  recovery: "cast",
  mana: 115,
  cost: "cast",
  shape: "single",
  share: 1,
  aim: "locked",
  predict: 0,
  hold: 0,
};
const score = (p: Partial<OutputInputs>, dps = 225) =>
  adjustedOutput(dps, { ...standard, ...p });

describe("adjusted damage output", () => {
  it("uses bounded diminishing returns and never awards points for zero damage", () => {
    expect(score({})).toBe(225);
    expect(score({ interval: 0, mana: 0 })).toBe(378);
    expect(score({ interval: 36, mana: 345 })).toBe(162);
    expect(score({ interval: 0, mana: 0, shape: "global" }, 0)).toBe(0);
    for (const key of ["interval", "mana"] as const) {
      const observations = [0, 1, 4, 30, 60, 200, 1000, 1e8].map((n) =>
        score({ [key]: n }),
      );
      expect(observations).toEqual([...observations].sort((a, b) => b - a));
      expect(new Set(observations).size).toBe(observations.length);
    }
    expect(score({ mana: 0, usesHealth: true })).toBe(225);
    expect(score({ mana: 345, usesHealth: true })).toBe(202.5);
  });
  it("allows a more usable skill to overtake a higher DPS one without counting totals", () => {
    const indices = rateMeasures(
      new Map([
        [
          "A",
          [
            {
              axis: "adjustedOutput",
              value: score({ interval: 4, mana: 60 }, 200),
            },
          ],
        ],
        [
          "B",
          [
            {
              axis: "adjustedOutput",
              value: score({ interval: 36, mana: 345 }, 260),
            },
          ],
        ],
        [
          "C",
          [
            {
              axis: "adjustedOutput",
              value: score({ interval: 4, mana: 60 }, 200),
            },
          ],
        ],
      ]),
    );
    expect(indices.get("A")).toMatchObject([{ percentile: 200 / 3, count: 3 }]);
    expect(indices.get("C")).toEqual(indices.get("A"));
    expect(indices.get("B")).toMatchObject([{ percentile: 50 / 3, count: 3 }]);
  });
  it("credits only extra damage and applies a target cap before the area bonus", () => {
    expect(score({ shape: "circle", size: 400 })).toBe(292.5);
    expect(score({ shape: "circle", size: 400, share: 0.5 })).toBe(258.75);
    expect(score({ shape: "line", size: 200 })).toBe(292.5);
    expect(score({ shape: "circle", size: 350 })).toBeLessThan(
      score({ shape: "circle", size: 420 }),
    );
    expect(score({ shape: "global" })).toBe(360);
    expect(score({ shape: "chain", size: 99999 })).toBeLessThan(360);
    for (const shape of ["shared", "single"] as const) {
      expect(score({ shape, size: 1000 })).toBe(225);
    }
  });
  it("accounts for dodge time and interruption without treating hit difficulty as a measured probability", () => {
    const aim = { aim: "point", size: 350, predict: 1, hold: 2 } as const;
    expect(score(aim)).toBe(151.875);
    expect(score({ ...aim, predict: 0 })).toBeGreaterThan(score(aim));
    expect(score({ ...aim, size: 700 })).toBeGreaterThan(score(aim));
    expect(score({ ...aim, hold: 0 })).toBeGreaterThan(score(aim));
    expect(score({ ...aim, aim: "intercept" })).toBeLessThan(score(aim));
    expect(
      outputFactors({ ...standard, aim: "trap", size: 1, predict: 4, hold: 30 })
        .ease,
    ).toBe(0.45);
  });
});

function fields(owner: string, raw: Record<string, string | number>) {
  return new Map<string, AttributeRelation | null>(
    Object.entries(raw).map(([field, value]) => [
      field,
      {
        kind: "ability",
        owner,
        field,
        value: String(value),
        labelZh: field,
        labelEn: field,
        zh: owner,
        en: owner,
        attributeId: owner + "~" + field,
        href: "/abilities/" + owner,
        descriptionZh: "",
        descriptionEn: "",
        sourcePath: "fixture",
      } as AttributeRelation,
    ]),
  );
}
function profile(
  owner: string,
  changes: Record<string, string | number> = {},
  trigger?: number,
  linked?: Map<string, SourceFields>,
) {
  const rows = fields(owner, {
    AbilityCooldown: 12,
    AbilityManaCost: 115,
    AbilityCharges: 0,
    AbilityCastPoint: 0.3,
    AbilityChannelTime: 0,
    ...changes,
  });
  const sources = new Map<string, SourceFields>(linked);
  sources.set(owner, rows);
  const levels = Object.fromEntries([...sources.keys()].map((id) => [id, 4]));
  return outputInputs(
    owner,
    scenarioInput(sources, levels, "max", owner),
    sources,
    4,
    trigger,
  );
}

describe("output inputs of the reviewed event", () => {
  it("covers exactly the reviewed base and independently unlocked damage events", () => {
    const ids = new Set<string>();
    for (const release of PURPOSE_RELEASES) {
      for (const [id, purpose] of getPurposeIndex(release)!) {
        if (purpose.status !== "active") continue;
        const effect = resolveEffects(purpose, new Set(purpose.requires));
        if (effect?.tags.some((key) => PURPOSE_TAGS[key].role === "damage"))
          ids.add(id);
      }
    }
    expect(new Set(Object.keys(deliveries))).toEqual(ids);
  });
  it("accepts repeated identical cast points, rejects mismatched units or levels", () => {
    const id = "lion_impale";
    const rows = fields(id, {
      AbilityCooldown: "12 / 12 / 12",
      AbilityCastPoint: "0.3 / 0.3 / 0.3",
      AbilityManaCost: "20%",
    });
    const read = (level: 4 | "max", ranks = 4) =>
      scenarioInput(new Map([[id, rows]]), { [id]: ranks }, level, id);
    expect(read("max")("AbilityCooldown")).toBeUndefined();
    expect(read(4)("AbilityCastPoint")).toBe(0.3);
    expect(read(4, 2)("AbilityCastPoint")).toBeUndefined();
    expect(read("max")("AbilityManaCost")).toBeUndefined();
    rows.get("AbilityCastPoint")!.value = "0.1 / 0.2 / 0.3";
    expect(read("max")("AbilityCastPoint")).toBeUndefined();
    expect(profile("lina_laguna_blade", { AbilityManaCost: "20%" })).toBe(
      "resources",
    );
  });
  it("uses the refill time only for actual charges and keeps longer cooldowns", () => {
    const a = "sniper_shrapnel";
    const charged = {
      AbilityCharges: 3,
      AbilityCooldown: 0,
      AbilityChargeRestoreTime: "50 / 45 / 40 / 35",
      radius: 475,
      damage_delay: 1.2,
    };
    expect(profile(a, charged)).toMatchObject({
      recovery: "charge",
      interval: 35,
    });
    expect(profile(a, { ...charged, AbilityCooldown: 40 })).toMatchObject({
      recovery: "cast",
      interval: 40,
    });
    expect(profile(a, { ...charged, AbilityChargeRestoreTime: 0 })).toBe(
      "resources",
    );
    expect(
      profile("abaddon_aphotic_shield", {
        AbilityChargeRestoreTime: 6,
        AbilityCooldown: 7,
        radius: 675,
      }),
    ).toMatchObject({ recovery: "cast", interval: 7 });
  });
  it("uses the benchmark trigger interval or a passive's own cost, not an unrelated active spell", () => {
    expect(
      profile("axe_counter_helix", { AbilityCooldown: 0.3, radius: 275 }, 4),
    ).toMatchObject({ interval: 4, recovery: "trigger" });
    expect(
      profile("techies_mutually_assured_destruction", {
        AbilityCooldown: 0,
        radius: 400,
        explosion_delay: 1.5,
      }),
    ).toMatchObject({ interval: 60, recovery: "trigger" });
    expect(
      profile("kez_kazurai_katana", {
        AbilityCooldown: 24,
        AbilityManaCost: 40,
      }),
    ).toMatchObject({ interval: 1, mana: 0, cost: "passive" });
    expect(
      profile("centaur_double_edge", { AbilityManaCost: 0, radius: 220 }),
    ).toMatchObject({ usesHealth: true, aim: "melee" });
  });
  it("prices activation, upkeep, multiple attacks, mana percentages, and travel separately", () => {
    expect(
      profile("leshrac_pulse_nova", {
        radius: 500,
        AbilityManaCost: 70,
        mana_cost_per_second: 60,
      }),
    ).toMatchObject({ mana: 370, cost: "upkeep" });
    expect(
      profile("viper_poison_attack", {
        AbilityCooldown: 0,
        AbilityManaCost: 20,
        max_stacks: 6,
      }),
    ).toMatchObject({ mana: 60, cost: "sequence", interval: 3 });
    expect(
      profile("obsidian_destroyer_arcane_orb", {
        AbilityManaCost: 0,
        mana_cost_percentage: 20,
      }),
    ).toMatchObject({ mana: 150, cost: "percent" });
    expect(
      profile("storm_spirit_ball_lightning", {
        AbilityCooldown: 0,
        AbilityManaCost: 30,
        ball_lightning_initial_mana_base: 25,
        ball_lightning_initial_mana_percentage: 7.5,
        ball_lightning_travel_cost_base: 10,
        ball_lightning_travel_cost_percent: 0.65,
        ball_lightning_move_speed: 2300,
        ball_lightning_aoe: 200,
      }),
    ).toMatchObject({ interval: 5, mana: 256 });
    expect(
      profile("ember_spirit_fire_remnant", {
        AbilityManaCost: 0,
        radius: 450,
        speed_multiplier: 250,
      }),
    ).toBe("resources");
    const o = "ember_spirit_activate_fire_remnant";
    expect(
      profile(
        "ember_spirit_fire_remnant",
        { AbilityManaCost: 0, radius: 450, speed_multiplier: 250 },
        undefined,
        new Map([[o, fields(o, { AbilityManaCost: 150 })]]),
      ),
    ).toMatchObject({ mana: 150, cost: "linked" });
  });
  it("uses only the required Shard pickup cost and rejects conflicting modifiers", () => {
    const id = "meepo_divided_we_stand";
    const parent = fields(id, {
      AbilityCooldown: "未提供",
      AbilityManaCost: "未提供",
    });
    const shard = { key: "special_bonus_shard", line: 1, value: "25 20 15 10" };
    parent.get("AbilityCooldown")!.modifiers = [shard];
    parent.get("AbilityManaCost")!.modifiers = [{ ...shard, value: "40" }];
    const test = () =>
      profile(
        "meepo_fling_release",
        {
          AbilityCooldown: 0,
          AbilityManaCost: 0,
          impact_radius: 200,
          fling_movespeed: 1000,
        },
        undefined,
        new Map([[id, parent]]),
      );
    expect(test()).toMatchObject({
      interval: 10,
      mana: 40,
      recovery: "linked",
    });
    parent.get("AbilityCooldown")!.modifiers = [shard, shard];
    expect(test()).toBe("resources");
  });
  it("does not give bonus coverage for a search radius, an upgrade, a blocked arrow or a shared pool", () => {
    expect(profile("undying_soul_rip", { radius: 1300 })).toMatchObject({
      shape: "single",
    });
    expect(
      profile("lion_finger_of_death", { cleave_ending_width: 350 }),
    ).toMatchObject({ shape: "single" });
    expect(
      profile("mirana_arrow", { arrow_speed: 900, arrow_width: 115 }),
    ).toMatchObject({
      shape: "single",
      aim: "intercept",
      size: 115,
      predict: expect.closeTo(0.3 + 600 / 900),
    });
    expect(
      profile("skywrath_mage_mystic_flare", { radius: 170 }),
    ).toMatchObject({ shape: "shared", size: 170 });
    expect(
      profile("sniper_assassinate", {
        AbilityCastPoint: 2,
        projectile_speed: 50,
      }),
    ).toMatchObject({ shape: "single", predict: 0, hold: 2 });
    expect(
      profile("lich_frost_nova", { radius: 200, damage: 160, aoe_damage: 200 }),
    ).toMatchObject({ share: 200 / 360 });
  });
  it("uses the affected area and preparation time of the scored event", () => {
    expect(
      profile("tinker_deploy_turrets", {
        drop_aoe_radius: 250,
        radius_explosion: 200,
        drop_delay: 0.5,
      }),
    ).toMatchObject({
      aim: "point",
      size: 250,
      predict: 0.8,
    });
    expect(
      profile("sandking_epicenter", {
        epicenter_radius_base: 450,
        epicenter_radius_increment: 13,
        epicenter_pulses: 20,
      }),
    ).toMatchObject({
      aim: "stay",
      size: 573.5,
    });
    expect(
      profile("dark_willow_shadow_realm", { max_damage_duration: 3 }),
    ).toMatchObject({
      aim: "attack",
      hold: 3,
      predict: 0,
    });
    expect(
      profile("ursa_fury_swipes", { AbilityCooldown: 0, AbilityManaCost: 0 }),
    ).toMatchObject({ interval: 3, recovery: "attack" });
  });
  it("keeps reworked effects separate and rejects incomplete or unreviewed rules", () => {
    const old = { range: 900, radius: 250, damage_per_tree: 15 };
    expect(profile("furion_curse_of_the_forest", old)).toMatchObject({
      shape: "circle",
      size: 900,
    });
    expect(profile("furion_curse_of_the_forest")).toMatchObject({
      shape: "single",
      aim: "attack",
    });
    expect(profile("future_skill")).toBe("delivery");
    expect(profile("lion_impale", { width: 140 })).toBe("delivery");
    expect(profile("lion_impale", { width: 140, speed: 0 })).toBe("delivery");
    expect(profile("lina_laguna_blade", { AbilityCooldown: "未提供" })).toBe(
      "resources",
    );
    expect(profile("lina_laguna_blade", { AbilityManaCost: -1 })).toBe(
      "resources",
    );
  });
});
