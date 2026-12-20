import { describe, expect, it } from "vitest";
import {
  buildAttributeEntries,
  type AttributeRelation,
} from "@/domain/attributes";
import {
  activePurpose,
  type AbilityPurpose,
} from "@/domain/ability-purpose/model";
import {
  calcKey,
  rateMeasures,
  ratingScore,
  type AbilityCalculation,
  type Measure,
} from "@/domain/ability-purpose/ratings";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import { ROLE_KEYS } from "@/domain/ability-purpose/taxonomy";
import { getPurposeIndex, PURPOSE_RELEASES } from "@/data/ability-purposes";
import type { CatalogAttributeValues } from "@/presentation/catalog-table-columns";
import { abilityCalculationColumns } from "@/presentation/ability-table-columns";
import { castDamage } from "@/server/services/ability-damage";
import { addAbilityTableValues } from "@/server/services/ability-table-values";

function cast(owner: string, fields: Record<string, number>) {
  return castDamage(owner, (field) => fields[field]);
}
describe("single-target spell output", () => {
  it("keeps an indivisible hit, damage rate and delayed ticks distinct", () => {
    expect(
      cast("earthshaker_fissure", {
        fissure_damage: 280,
        AbilityCooldown: 15,
        fissure_duration: 8,
      }),
    ).toMatchObject({ total: 280, seconds: 1 });
    expect(
      cast("bex_shriek", {
        damage: 40,
        projectile_count: 20,
        damage_per_second_tooltip: 200,
        AbilityChannelTime: 4,
        AbilityCooldown: 12,
      }),
    ).toMatchObject({ total: 800, seconds: 4 });
    expect(
      cast("bex_eldritch_grasp", {
        pull_damage: 150,
        damage_per_second: 25,
        duration: 3,
        AbilityCooldown: 14,
      }),
    ).toMatchObject({ total: 225, seconds: 3 });
    expect(
      cast("skeleton_king_hellfire_blast", {
        damage: 140,
        blast_dot_damage: 80,
        blast_dot_duration: 2,
        blast_stun_duration: 1.8,
      }),
    ).toMatchObject({ total: 300 });
    expect(
      cast("venomancer_venomous_gale", {
        strike_damage: 100,
        tick_damage: 100,
        duration: 15,
        tick_interval: 3,
      }),
    ).toMatchObject({ total: 600 });
    expect(
      cast("queenofpain_shadow_strike", {
        strike_damage: 140,
        duration_damage: 100,
        duration: 13,
        damage_interval: 3,
      }),
    ).toMatchObject({ total: 540 });
    expect(
      cast("disruptor_thunder_strike", {
        strike_damage: 120,
        strikes: 4,
        strike_interval: 2,
        AbilityCooldown: 9,
      }),
    ).toMatchObject({ total: 480, seconds: 6 });
  });
  it("evaluates both impacts on the same target and requires every multiplier", () => {
    expect(
      cast("meepo_poof", { poof_damage: 140, AbilityCooldown: 6 }),
    ).toMatchObject({
      total: 280,
      formula: "140 + 140",
      condition: expect.stringContaining("原地传送"),
    });
    expect(
      cast("mirana_starfall", {
        damage: 300,
        secondary_starfall_damage_percent: 80,
        AbilityCooldown: 12,
      }),
    ).toMatchObject({
      total: 540,
      formula: "300 + 300 × 80%",
      seconds: 1,
    });
    expect(cast("mirana_starfall", { damage: 300 })).toBeUndefined();
    expect(
      cast("legion_commander_overwhelming_odds", {
        damage: 130,
        damage_per_hero: 130,
        damage_per_unit: 20,
      }),
    ).toMatchObject({ total: 260 });
    expect(
      cast("rattletrap_battery_assault", {
        damage: 95,
        duration: 10.5,
        interval: 0.7,
      }),
    ).toMatchObject({ total: 1425 });
    expect(
      cast("disruptor_thunder_strike", { strike_damage: 12, strikes: 2.5 }),
    ).toBeUndefined();
  });
  it("does not confuse charges, hit counts, cast lockouts and overlapping duration", () => {
    expect(
      cast("leshrac_diabolic_edict", {
        damage: 30,
        num_explosions: 40,
        AbilityDuration: 8,
        AbilityCooldown: 19,
      }),
    ).toMatchObject({ total: 1200, seconds: 8 });
    expect(
      cast("sniper_shrapnel", {
        shrapnel_damage: 75,
        duration: 10,
        AbilityCharges: 3,
        AbilityChargeRestoreTime: 35,
        AbilityCooldown: 0,
      }),
    ).toMatchObject({ total: 750, seconds: 10 });
    expect(
      cast("techies_land_mines", {
        damage: 700,
        AbilityCharges: 3,
        AbilityChargeRestoreTime: 12,
        AbilityCooldown: 0.25,
      }),
    ).toMatchObject({ total: 700, seconds: 1 });
    expect(
      cast("pugna_life_drain", {
        life_drain: 350,
        AbilityDuration: 10,
        AbilityCooldown: 7,
      }),
    ).toMatchObject({ total: 3500, seconds: 10 });
    expect(
      cast("bex_cosmic_horrors", {
        impact_damage: 125,
        horror_damage_tooltip: 36,
        horror_lifetime: 14,
        AbilityCooldown: 16,
      }),
    ).toMatchObject({ total: 125, seconds: 1 });
  });
  it("refuses missing stages, non-finite input, unknown abilities and invalid divisors", () => {
    expect(
      cast("bex_eldritch_grasp", { pull_damage: 150, duration: 3 }),
    ).toBeUndefined();
    expect(
      cast("venomancer_venomous_gale", {
        strike_damage: 100,
        tick_damage: 100,
        duration: 15,
        tick_interval: 0,
      }),
    ).toBeUndefined();
    expect(cast("lina_laguna_blade", { damage: Infinity })).toBeUndefined();
    expect(
      cast("unknown", { damage: 200, AbilityDuration: 5 }),
    ).toBeUndefined();
    expect(
      cast("lina_laguna_blade", { damage: 690, AbilityCooldown: 0 })?.seconds,
    ).toBe(1);
    expect(
      cast("techies_land_mines", {
        damage: 700,
        AbilityCharges: 3,
        AbilityCooldown: 0.25,
      })?.seconds,
    ).toBe(1);
  });
});

describe("release-wide role normalization", () => {
  it("gives equal inputs the same rank and rejects unconverted mixed units", () => {
    const samples = new Map<string, Measure[]>([
      [
        "a",
        [
          { axis: "heal", value: 100 },
          { axis: "shield", value: 30 },
        ],
      ],
      [
        "b",
        [
          { axis: "heal", value: 200 },
          { axis: "shield", value: 20 },
        ],
      ],
      [
        "c",
        [
          { axis: "heal", value: 200 },
          { axis: "shield", value: 10 },
        ],
      ],
      [
        "d",
        [
          { axis: "heal", value: 400 },
          { axis: "shield", value: 10 },
        ],
      ],
    ]);
    const results = rateMeasures(samples);
    expect(results.get("a")).toMatchObject([
      { percentile: 12.5, count: 4 },
      { percentile: 87.5, count: 4 },
    ]);
    expect(results.get("b")).toMatchObject([
      { percentile: 50 },
      { percentile: 62.5 },
    ]);
    expect(results.get("c")?.[1].percentile).toBe(25);
    expect(ratingScore(results.get("b")!)).toBeNull();
    expect(ratingScore([results.get("b")![0]])).toBe(50);
    expect(ratingScore([])).toBeNull();
  });
  it("uses one best observation per owner, reverses fade delay and omits incomplete populations", () => {
    const results = rateMeasures(
      new Map<string, Measure[]>([
        [
          "a",
          [
            { axis: "fade", value: 1 },
            { axis: "fade", value: 0 },
            { axis: "speed", value: 10 },
            { axis: "speed", value: 30 },
          ],
        ],
        [
          "b",
          [
            { axis: "fade", value: 0.5 },
            { axis: "speed", value: 10 },
            { axis: "speedPct", value: 99 },
          ],
        ],
        ["c", [{ axis: "speedPct", value: NaN }]],
      ]),
    );
    expect(results.get("a")).toMatchObject([
      { value: 0, percentile: 75, count: 2 },
      { value: 30, percentile: 75, count: 2 },
    ]);
    expect(results.get("b")).toHaveLength(2);
    expect(results.has("c")).toBe(false);
    expect(
      rateMeasures(
        new Map<string, Measure[]>([
          ["a", [{ axis: "count", value: 1 }]],
          ["b", [{ axis: "count", value: 1 }]],
        ]),
      ).get("b")?.[0].percentile,
    ).toBe(50);
  });
  it("registers all eight scores and all three damage columns for pinned releases", () => {
    expect(abilityCalculationColumns.map((c) => c.key)).toEqual(
      expect.arrayContaining(
        [...ROLE_KEYS, "primary", "dps", "effectiveDps", "totalDamage"].map(
          (k) => "calc:" + k,
        ),
      ),
    );
    for (const release of PURPOSE_RELEASES.slice(0, 4)) {
      expect(getPurposeIndex(release)).toBeDefined();
      expect(release.calculations).toBe("base-v1");
      expect(
        getPurposeIndex({ ...release, sourceCommit: "unverified" }),
      ).toBeUndefined();
    }
  });
});

function row(
  owner: string,
  field: string,
  value: string,
  labelZh: string = field,
): AttributeRelation {
  return {
    owner,
    field,
    value,
    labelZh,
    labelEn: field,
    kind: "ability",
    zh: owner,
    en: owner,
    attributeId: "ability~" + owner + "~" + field,
    href: "/abilities/" + owner,
    descriptionZh: "",
    descriptionEn: "",
    sourcePath: "fixture",
  };
}
function withCosts(rows: AttributeRelation[]) {
  return [
    ...rows,
    ...[...new Set(rows.map((x) => x.owner))].flatMap((id) => [
      row(id, "AbilityCooldown", "15"),
      row(id, "AbilityManaCost", "100"),
      row(id, "AbilityCharges", "0"),
    ]),
  ];
}
function project(
  level: StrengthLevel,
  selection: string[],
  extra: AttributeRelation[] = [],
) {
  const rows = [
    ...[
      "bex_eldritch_grasp",
      "bex_shriek",
      "lina_laguna_blade",
      "lion_impale",
    ].map((id) => row(id, "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL")),
    ...[
      "bex_eldritch_grasp",
      "bex_shriek",
      "lina_laguna_blade",
      "lion_impale",
    ].flatMap((id) => [
      row(id, "AbilityCharges", "0"),
      row(id, "AbilityManaCost", "115"),
      row(id, "AbilityCastPoint", "0.3"),
      ...(id === "bex_shriek" ? [] : [row(id, "AbilityChannelTime", "0")]),
    ]),
    row("bex_eldritch_grasp", "tentacle_range", "425 / 475 / 525 / 575"),
    row("bex_eldritch_grasp", "tentacle_pull_to_range", "75"),
    row("lion_impale", "duration", "2.2", "眩晕时间"),
    row("lion_impale", "width", "140"),
    row("lion_impale", "speed", "2800"),
    row("bex_shriek", "projectile_width_start", "80"),
    row("bex_shriek", "projectile_width_end", "300"),
    row("bex_shriek", "projectile_speed", "1500"),
    row("bex_eldritch_grasp", "pull_damage", "60 / 90 / 120 / 150"),
    row("bex_eldritch_grasp", "damage_per_second", "10 / 15 / 20 / 25"),
    row("bex_eldritch_grasp", "duration", "3"),
    row("bex_eldritch_grasp", "AbilityCooldown", "26 / 22 / 18 / 14"),
    row(
      "bex_eldritch_grasp",
      "slow_pct",
      "-25 / -30 / -35 / -40",
      "移动速度减缓",
    ),
    row("bex_shriek", "damage_per_second_tooltip", "50 / 100 / 150 / 200"),
    row("bex_shriek", "AbilityChannelTime", "4"),
    row("bex_shriek", "AbilityCooldown", "21 / 18 / 15 / 12"),
    row("lina_laguna_blade", "damage", "570 / 615 / 690"),
    row("lina_laguna_blade", "AbilityCooldown", "50"),
    row("lion_impale", "damage", "300"),
    row("lion_impale", "AbilityCooldown", "0"),
    row("other", "slow_pct", "20", "移动速度减缓"),
    ...extra,
  ];
  for (const a of rows) if (a.field === "slow_pct") a.displayPercent = true;
  const purposes = new Map<string, AbilityPurpose>([
    [
      "bex_eldritch_grasp",
      activePurpose({ tags: ["pull", "slow", "dot", "hit"] }),
    ],
    ["bex_shriek", activePurpose({ tags: ["dot"] })],
    ["lina_laguna_blade", activePurpose({ tags: ["hit"] })],
    ["lion_impale", activePurpose({ tags: ["hit", "stun"] })],
    ["puck_waning_rift", activePurpose({ tags: ["hit"] })],
    [
      "other",
      activePurpose({
        tags: ["slow"],
        branches: [{ requires: ["shard"], tags: ["hit"] }],
      }),
    ],
    ["retired", { status: "retired", note: "test" }],
  ]);
  const levels = Object.fromEntries(
    [...purposes.keys()].map((o) => [o, o === "lina_laguna_blade" ? 3 : 4]),
  );
  const values: CatalogAttributeValues["values"] = {};
  addAbilityTableValues(
    buildAttributeEntries(rows),
    purposes,
    new Set(selection),
    values,
    { levels, level },
  );
  return values as Record<string, Record<string, AbilityCalculation>>;
}
describe("computed column projections", () => {
  const keys = abilityCalculationColumns.map((c) => c.key);
  it("keeps grade, role, raw output, missing cooldown and upgrades separate", () => {
    const data = project("max", keys);
    const grip = data.bex_eldritch_grasp;
    expect(grip[calcKey("primary")]).toEqual(grip[calcKey("disable")]);
    expect(grip[calcKey("totalDamage")]).toMatchObject({
      level: 4,
      value: 225,
    });
    expect(grip[calcKey("dps")]).toMatchObject({
      level: 4,
      value: 75,
    });
    expect(grip[calcKey("damage")]).toMatchObject({
      value: 12.5,
      factors: [{ axis: "adjustedOutput", count: 4 }],
      damage: { effectiveDps: 56.25 },
    });
    expect(grip[calcKey("disable")]).toMatchObject({
      factors: [{ axis: "controlSeconds", count: 2 }],
      impact: {
        terms: [
          { key: "dSlow", args: [40, 3], value: expect.closeTo(0.54) },
          { key: "dShift", args: [500] },
        ],
      },
    });
    expect(data.other[calcKey("disable")]).toMatchObject({
      reason: "effect",
    });
    expect(data.other[calcKey("damage")]).toEqual({
      role: "damage",
      reason: "base",
    });
    expect(data.lion_impale[calcKey("totalDamage")]).toMatchObject({
      value: 300,
    });
    expect(data.lion_impale[calcKey("dps")]).toMatchObject({
      value: 300,
    });
    expect(data.lion_impale[calcKey("damage")]).toMatchObject({
      value: 62.5,
      factors: [{ axis: "adjustedOutput", count: 4 }],
      damage: { effectiveDps: 225 },
    });
    expect(data.retired).toBeUndefined();
  });
  it("compares the full population for just one requested column and honors level bounds", () => {
    const data = project(4, [calcKey("damage")]);
    expect(data.lina_laguna_blade[calcKey("damage")]).toMatchObject({
      reason: "level",
    });
    expect(data.bex_shriek).toEqual({
      [calcKey("damage")]: project(4, keys).bex_shriek[calcKey("damage")],
    });
    expect(data.bex_shriek[calcKey("damage")]).toMatchObject({
      value: 50,
      factors: [{ axis: "adjustedOutput", count: 3 }],
      damage: { effectiveDps: 150 },
    });
    expect(
      project(1, keys).bex_eldritch_grasp[calcKey("totalDamage")],
    ).toMatchObject({ level: 1, value: 90 });
  });
  it("does not reuse a duplicate or percentage as a raw damage amount", () => {
    expect(
      project("max", keys, [
        row("bex_shriek", "damage_per_second_tooltip", "900"),
      ]).bex_shriek[calcKey("damage")],
    ).toMatchObject({ reason: "damage" });
    expect(
      project("max", keys, [row("puck_waning_rift", "damage", "5%")])
        .puck_waning_rift[calcKey("totalDamage")],
    ).toMatchObject({ reason: "damage" });
  });
  it("counts deployed units rather than drops and distinguishes hit points from hits", () => {
    const pinned = PURPOSE_RELEASES.find((p) => p.clientVersion === "7028")!;
    const reviewed = getPurposeIndex(pinned)!;
    const rows = [
      row("tinker_deploy_turrets", "missile_damage", "80"),
      row("tinker_deploy_turrets", "missile_spawn_interval", "1.5"),
      row("tinker_deploy_turrets", "turret_duration", "4.5", "炮塔持续时间"),
      row("tinker_deploy_turrets", "turret_hp", "160", "炮塔生命值"),
      row("monkey_king_wukongs_command", "attack_speed", "1.1"),
      row("monkey_king_wukongs_command", "duration", "14", "持续时间"),
      row("clinkz_wind_walk", "skeleton_count", "4", "骷髅弓手数量"),
      row("clinkz_wind_walk", "damage_percent", "20"),
      row("clinkz_wind_walk", "attack_rate", "1"),
      row("clinkz_wind_walk", "skeleton_duration", "30"),
      row("clinkz_wind_walk", "skeleton_building_damage_reduction", "75"),
      {
        ...row("visage_summon_familiars", "familiar_count", "2", "未命名参数"),
        inAbilityDescription: true as const,
      },
      row("tinker_deploy_turrets", "drop_count", "1"),
      row("tinker_deploy_turrets", "turrets_per_drop", "3"),
      row("monkey_king_wukongs_command", "num_first_soldiers", "5"),
      row("monkey_king_wukongs_command", "num_second_soldiers", "9"),
      row(
        "clinkz_wind_walk",
        "skeleton_health_tooltip",
        "2",
        "骷髅弓手生命格数",
      ),
      row("weaver_the_swarm", "attacks", "5", "生命格数"),
      row("warlock_rain_of_chaos", "golem_hp", "3000", "地狱火生命值"),
      row("warlock_rain_of_chaos", "golem_dmg", "200", "地狱火攻击力"),
      row("visage_summon_familiars", "familiar_hp", "750", "佣兽生命值"),
      row(
        "visage_summon_familiars",
        "familiar_attack_damage",
        "75",
        "佣兽攻击力",
      ),
      row("venomancer_plague_ward", "ward_max_health", "450", "守卫生命值"),
    ];
    const evaluate = (source: AttributeRelation[]) => {
      const levels = Object.fromEntries(rows.map(({ owner }) => [owner, 3]));
      const values: CatalogAttributeValues["values"] = {};
      addAbilityTableValues(
        buildAttributeEntries(withCosts(source)),
        new Map(rows.map(({ owner }) => [owner, reviewed.get(owner)!])),
        new Set(["effect:unitHealth", "effect:unitAttack", calcKey("forces")]),
        values,
        { levels, level: "max" },
      );
      return values;
    };
    const data = evaluate(rows);
    const forces = calcKey("forces");
    expect(data.tinker_deploy_turrets[forces]).toMatchObject({
      factors: [{ axis: "forceValue", count: 4 }],
      impact: {
        modifiers: expect.arrayContaining([
          expect.objectContaining({ key: "unitGroup", args: [3] }),
        ]),
      },
    });
    // 14 soldiers in two rings, with three in contact with the target.
    expect(data.monkey_king_wukongs_command[forces]).toMatchObject({
      impact: {
        modifiers: expect.arrayContaining([
          expect.objectContaining({ key: "unitGroup", args: [3] }),
          expect.objectContaining({ key: "unitAttackLimit", args: [14, 3] }),
        ]),
      },
    });
    expect(data.clinkz_wind_walk[forces]).toMatchObject({
      impact: {
        terms: [
          { key: "unitPower", args: [40, 1] },
          { key: "unitHp", args: [300] },
        ],
        modifiers: expect.arrayContaining([
          expect.objectContaining({ key: "unitWall", args: [2] }),
        ]),
      },
    });
    expect(data.visage_summon_familiars[forces]).toMatchObject({
      impact: {
        terms: [
          { key: "unitPower", args: [75, 1] },
          { key: "unitHp", args: [750] },
        ],
      },
    });
    expect(data.weaver_the_swarm["effect:unitHealth"]).toMatchObject({
      parts: [{ value: "5" }],
    });
    expect(data.warlock_rain_of_chaos["effect:unitAttack"]).toMatchObject({
      parts: [{ field: "golem_dmg", value: "200" }],
    });
    expect(
      evaluate(rows.filter((r) => r.field !== "turrets_per_drop"))
        .tinker_deploy_turrets[forces],
    ).toMatchObject({ reason: "effect" });
  });
  it("keeps older hit counters separate from the Plague Ward HP with the same caption", () => {
    const pinned = PURPOSE_RELEASES.find((p) => p.clientVersion === "6918")!;
    const reviewed = getPurposeIndex(pinned)!;
    const shaman = "shadow_shaman_mass_serpent_ward";
    const rows = [
      row(shaman, "ward_count", "10"),
      row(shaman, "duration", "45", "持续时间"),
      row(shaman, "ward_damage_tooltip", "120", "守卫攻击力"),
      row("venomancer_plague_ward", "duration", "40", "持续时间"),
      row("venomancer_plague_ward", "ward_damage_tooltip", "40", "守卫攻击力"),
      row(shaman, "ward_health", "4", "守卫生命值"),
      row(shaman, "hits_to_destroy_tooltip", "2", "摧毁所需次数"),
      row(
        "undying_tombstone",
        "hits_to_destroy_tooltip",
        "8",
        "摧毁所需攻击次数",
      ),
      row(
        "clinkz_wind_walk",
        "skeleton_health_tooltip",
        "2",
        "骷髅弓手摧毁所需攻击次数",
      ),
      row("weaver_the_swarm", "destroy_attacks", "9", "甲虫可承受攻击次数"),
      row("venomancer_plague_ward", "ward_hp_tooltip", "450", "守卫生命值"),
      row("visage_summon_familiars", "familiar_hp", "750", "佣兽生命值"),
    ];
    const values: CatalogAttributeValues["values"] = {};
    addAbilityTableValues(
      buildAttributeEntries(withCosts(rows)),
      new Map(rows.map(({ owner }) => [owner, reviewed.get(owner)!])),
      new Set(["effect:unitHealth", calcKey("forces")]),
      values,
      {
        level: "max",
        levels: Object.fromEntries(rows.map(({ owner }) => [owner, 4])),
      },
    );
    expect(values[shaman]["effect:unitHealth"]).toMatchObject({
      parts: [{ field: "hits_to_destroy_tooltip" }],
    });
    expect(values[shaman][calcKey("forces")]).toMatchObject({
      factors: [{ axis: "forceValue", count: 2 }],
      impact: {
        terms: [{ key: "unitPower" }, { key: "unitHp", args: [300] }],
        modifiers: expect.arrayContaining([
          expect.objectContaining({ key: "unitWall", args: [2] }),
        ]),
      },
    });
    expect(values.venomancer_plague_ward[calcKey("forces")]).toMatchObject({
      factors: [{ axis: "forceValue", count: 2 }],
      impact: { terms: [{ key: "unitPower" }, { key: "unitHp", args: [450] }] },
    });
  });
  it("compares each role in its own unit and does not use extra ranks or another skill's levels", () => {
    const pinned = PURPOSE_RELEASES.find(
      (p) => String(p.clientVersion) === "7028",
    )!;
    const reviewed = getPurposeIndex(pinned)!;
    const rows = [
      row("abaddon_aphotic_shield", "damage_absorb", "210", "全伤害护盾"),
      row("ember_spirit_flame_guard", "absorb_amount", "300", "魔法护盾"),
      row("ember_spirit_flame_guard", "shield_pct_absorb", "70"),
      row("shadow_shaman_mass_serpent_ward", "duration", "45", "持续时间"),
      row(
        "shadow_shaman_mass_serpent_ward",
        "hits_to_destroy_tooltip",
        "2",
        "摧毁所需次数",
      ),
      row(
        "shadow_shaman_mass_serpent_ward",
        "ward_damage_tooltip",
        "120",
        "守卫攻击力",
      ),
      row("sniper_take_aim", "passive_attack_range_bonus", "400"),
      row("clinkz_strafe", "attack_speed_bonus", "240", "攻击速度加成"),
      row("bounty_hunter_track", "bonus_gold", "120"),
      row("abaddon_aphotic_shield", "duration", "12"),
      row("ember_spirit_flame_guard", "duration", "18"),
      row("meepo_poof", "cast_duration", "1.5"),
      row("wisp_relocate", "cast_delay", "3.5 / 3.25 / 3"),
      row("bounty_hunter_track", "duration", "25"),
      row("slardar_amplify_damage", "duration", "18"),
      row("meepo_divided_we_stand", "tooltip_clones", "1 / 2 / 3 / 4"),
      row("shadow_shaman_mass_serpent_ward", "ward_count", "10"),
      row(
        "sniper_take_aim",
        "active_attack_range_bonus",
        "75 / 150 / 225 / 300",
      ),
      row("clinkz_strafe", "attack_range_bonus", "200", "攻击距离加成"),
      row(
        "invoker_alacrity",
        "bonus_attack_speed",
        "10 / 22 / 34 / 46 / 58 / 70 / 82 / 94 / 106",
        "攻击速度提升（雷）",
      ),
      row("bounty_hunter_track", "bonus_gold_self", "240"),
      row("doom_bringer_devour", "bonus_gold", "140"),
    ];
    const levels = Object.fromEntries(rows.map(({ owner }) => [owner, 4]));
    levels.meepo_divided_we_stand = levels.wisp_relocate = 3;
    levels.invoker_alacrity = 1;
    const values: CatalogAttributeValues["values"] = {};
    addAbilityTableValues(
      buildAttributeEntries(withCosts(rows)),
      new Map(rows.map(({ owner }) => [owner, reviewed.get(owner)!])),
      new Set(keys),
      values,
      { level: "max", levels },
    );
    const expected = [
      [
        "abaddon_aphotic_shield",
        "protect",
        "prevented",
        "barrier",
        [210, 5],
        75,
      ],
      ["meepo_poof", "mobility", "extraDistance", "channel", [1.5], 25],
      ["bounty_hunter_track", "intel", "intelValue", "trueSight", [25], 75],
      ["meepo_divided_we_stand", "forces", "forceValue", "unitGroup", [3], 25],
      ["sniper_take_aim", "empower", "combatGain", "buffRange", [700, 5], 25],
      [
        "bounty_hunter_track",
        "growth",
        "growthValue",
        "repeatGold",
        [3, 240],
        25,
      ],
    ] as const;
    for (const [owner, role, axis, key, args, percentile] of expected) {
      const cell = values[owner][calcKey(role)] as AbilityCalculation;
      expect(cell, owner).toMatchObject({
        value: percentile,
        factors: [{ axis, count: 2, percentile }],
      });
      if (!("impact" in cell && cell.impact)) throw new Error(owner);
      expect([...cell.impact.terms, ...cell.impact.modifiers]).toContainEqual(
        expect.objectContaining({ key, args }),
      );
    }
    expect(values.invoker_alacrity[calcKey("empower")]).toMatchObject({
      reason: "sample",
    });
  });
});
