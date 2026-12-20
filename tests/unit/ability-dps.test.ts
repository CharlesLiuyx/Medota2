import { describe, expect, it } from "vitest";
import { B } from "@/domain/ability-purpose/benchmark";
import { activePurpose } from "@/domain/ability-purpose/model";
import {
  type AbilityCalculation,
  type DamageType,
  calcKey,
  OUTPUT_COLUMNS,
} from "@/domain/ability-purpose/ratings";
import {
  type AttributeRelation,
  buildAttributeEntries,
} from "@/domain/attributes";
import {
  parseCatalogTablePreferences,
  currentColumnKey,
} from "@/presentation/catalog-table-columns";
import { castDamage } from "@/server/services/ability-damage";
import { scenarioDamage } from "@/server/services/ability-scenarios";
import {
  damageSource,
  resolveDamage,
} from "@/server/services/ability-scenarios/mitigation";
import { addAbilityTableValues } from "@/server/services/ability-table-values";

const cast = (owner: string, fields: Record<string, number>) =>
  castDamage(owner, (k) => fields[k])!;
const scenario = (
  owner: string,
  fields: Record<string, number>,
  type?: DamageType,
) => scenarioDamage(owner, "7.42a", (k) => fields[k], type)?.damage;
const instant = cast("lion_impale", {
  damage: 300,
  AbilityCooldown: 25,
  AbilityCharges: 3,
  AbilityChargeRestoreTime: 50,
  AbilityChannelTime: 2,
});

describe("DPS during one damage event", () => {
  it("keeps an instant hit of 300 at 300 DPS across damage types and cooldowns", () => {
    expect([B.targetArmor, B.targetMagicResistance]).toEqual([15, 25]);
    for (const [type, value] of [
      ["physical", 300 / 1.9],
      ["magical", 225],
      ["pure", 300],
    ] as const) {
      const damage = resolveDamage(instant, { type });
      expect(damage).toMatchObject({ total: 300, dps: 300, seconds: 1 });
      expect(damage.effectiveDps).toBeCloseTo(value, 8);
      expect(damage.effectiveTotal).toBeCloseTo(value, 8);
      expect(damage).toEqual(
        resolveDamage(cast("lion_impale", { damage: 300 }), { type }),
      );
    }
  });

  it("uses the window of actual damage, excluding windup, effect duration and charge refill", () => {
    const hit = cast("keeper_of_the_light_illuminate", {
      total_damage: 300,
      AbilityChannelTime: 5,
    });
    expect(resolveDamage(hit, { type: "magical" })).toMatchObject({
      seconds: 1,
      dps: 300,
      effectiveDps: 225,
    });
    const dot = cast("bex_eldritch_grasp", {
      pull_damage: 150,
      damage_per_second: 25,
      duration: 3,
      AbilityCooldown: 14,
    });
    expect(resolveDamage(dot, { type: "magical" })).toMatchObject({
      total: 225,
      seconds: 3,
      dps: 75,
      effectiveDps: 56.25,
    });
    const wheel = cast("ringmaster_wheel", {
      aura_damage: 90,
      trap_duration: 4,
      explosion_damage: 575,
      AbilityCooldown: 70,
    });
    expect(resolveDamage(wheel, { type: "magical" })).toMatchObject({
      total: 935,
      seconds: 4,
      dps: 233.75,
      effectiveDps: 175.3125,
    });
    const timed = cast("skywrath_mage_mystic_flare", {
      damage: 600,
      duration: 0.5,
    });
    expect(resolveDamage(timed, { type: "magical" })).toMatchObject({
      seconds: 1,
      dps: 600,
      effectiveDps: 450,
    });
    const burst = scenario("luna_eclipse", {
      beams: 12,
      hit_count: 5,
      beam_interval: 0.6,
      damage: 100,
    });
    // Lucent Beam is a distinct, required source. No standalone damage constant.
    expect(burst).toBeUndefined();
    const impacts = cast("disruptor_thunder_strike", {
      strikes: 4,
      strike_damage: 120,
      strike_interval: 2,
    });
    expect(resolveDamage(impacts, { type: "magical" })).toMatchObject({
      seconds: 6,
      dps: 80,
      effectiveDps: 60,
    });
  });

  it("resolves attack, spell and pure components independently, including delayed detonations", () => {
    const fissure = scenario("elder_titan_earth_splitter", { damage_pct: 50 })!;
    const result = resolveDamage(fissure, { type: "magical" });
    expect(result).toMatchObject({
      total: 1000,
      dps: 1000,
      parts: [
        { type: "physical", raw: 500 },
        { type: "magical", raw: 500, taken: 375 },
      ],
    });
    expect(result.effectiveDps).toBeCloseTo(500 / 1.9 + 375, 8);
    const step = resolveDamage(
      scenario("void_spirit_astral_step", {
        pop_damage: 330,
        pop_damage_delay: 1.25,
      })!,
      { type: "magical" },
    );
    expect(step.dps).toBe(424);
    expect(step.effectiveDps).toBeCloseTo((200 / 1.9 + 330 * 0.75) / 1.25, 8);
    const jump = resolveDamage(
      scenario("enchantress_bunny_hop", {
        distance_cap: 1750,
        distance_damage_pct: 20,
      })!,
    );
    expect(jump.parts?.map((p) => p.type)).toEqual(["physical", "pure"]);
    expect(jump.effectiveDps).toBeCloseTo(200 / 1.9 + 120, 8);
    expect(scenario("sniper_assassinate", { damage: 500 })).toBeUndefined();
  });

  it("uses HP actually lost for subsequent ticks and mitigates each point once", () => {
    const fields = { damage_duration: 2, tick_rate: 1, percent_damage: 10 };
    expect(scenario("winter_wyvern_arctic_burn", fields)).toBeUndefined();
    const burn = resolveDamage(
      scenario("winter_wyvern_arctic_burn", fields, "magical")!,
      { type: "magical" },
    );
    expect(burn).toMatchObject({
      total: 192.5,
      seconds: 2,
      dps: 96.25,
      effectiveDps: 72.1875,
    });
    const curse = resolveDamage(
      scenario(
        "witch_doctor_maledict",
        { AbilityDamage: 10, AbilityDuration: 4, ticks: 2, bonus_damage: 50 },
        "magical",
      )!,
      { type: "magical" },
    );
    const first = 20 + (300 + 20 * 0.75) * 0.5;
    expect(curse.total).toBe(first + 20 + (300 + (first + 20) * 0.75) * 0.5);
    expect(curse.effectiveDps).toBe((curse.total * 0.75) / 4);
  });

  it("does not guess an interval or a default magical type", () => {
    const raw = resolveDamage(
      cast("enigma_malefice", { damage: 100, stun_instances: 3 }),
      { type: "magical" },
    );
    expect(raw.total).toBe(300);
    expect(raw.dps).toBeUndefined();
    expect(resolveDamage(instant).dps).toBe(300);
    expect(resolveDamage(instant).effectiveDps).toBeUndefined();
    expect(
      resolveDamage({ ...instant, split: { physical: 100, magical: 199 } })
        .effectiveDps,
    ).toBeUndefined();
    expect(damageSource("unknown", new Map())).toBeUndefined();
    expect(damageSource("nyx_assassin_spiked_carapace", new Map())?.type).toBe(
      "magical",
    );
    expect(damageSource("spectre_dispersion", new Map())?.type).toBe(
      "physical",
    );
    expect(damageSource("bristleback_hairball", new Map())).toBeUndefined();
  });
});

function row(owner: string, field: string, value: string): AttributeRelation {
  return {
    owner,
    field,
    value,
    labelZh: field,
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
function compare(extra: AttributeRelation[] = []) {
  const rows = [
    ...[
      "lion_impale",
      "bex_shriek",
      "lina_laguna_blade",
      "lina_dragon_slave",
    ].flatMap((id) => [
      row(id, "AbilityCharges", "0"),
      row(id, "AbilityCooldown", "12"),
      row(id, "AbilityManaCost", "115"),
      row(id, "AbilityCastPoint", "0"),
      ...(id === "bex_shriek" ? [] : [row(id, "AbilityChannelTime", "0")]),
    ]),
    row("lion_impale", "width", "140"),
    row("lion_impale", "speed", "2800"),
    row("bex_shriek", "projectile_width_start", "80"),
    row("bex_shriek", "projectile_width_end", "300"),
    row("bex_shriek", "projectile_speed", "1500"),
    row("lina_dragon_slave", "dragon_slave_width_initial", "275"),
    row("lina_dragon_slave", "dragon_slave_width_end", "200"),
    row("lina_dragon_slave", "dragon_slave_speed", "1200"),
    row("lion_impale", "damage", "300"),
    row("lion_impale", "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
    row("bex_shriek", "damage_per_second_tooltip", "300"),
    row("bex_shriek", "AbilityChannelTime", "4"),
    row("bex_shriek", "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
    row("lina_laguna_blade", "damage", "300"),
    row("lina_laguna_blade", "AbilityUnitDamageType", "DAMAGE_TYPE_PURE"),
    row("lina_dragon_slave", "dragon_slave_damage", "400"),
    row("lina_dragon_slave", "AbilityUnitDamageType", "DAMAGE_TYPE_PHYSICAL"),
    row("earthshaker_fissure", "fissure_damage", "350"),
    row("enigma_malefice", "damage", "100"),
    row("enigma_malefice", "stun_instances", "3"),
    row("enigma_malefice", "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
    ...extra,
  ];
  const values: Record<string, Record<string, AbilityCalculation>> = {};
  addAbilityTableValues(
    buildAttributeEntries(rows),
    new Map(rows.map(({ owner }) => [owner, activePurpose({ tags: ["hit"] })])),
    new Set(["calc:damage", "calc:primary", ...OUTPUT_COLUMNS.map(calcKey)]),
    values,
    {
      level: "max",
      levels: Object.fromEntries(rows.map(({ owner }) => [owner, 1])),
    },
  );
  return values;
}

describe("output score", () => {
  it("keeps DPS comparable and distinguishes aiming and channeling in the score", () => {
    const results = compare();
    expect(results.bex_shriek["calc:totalDamage"]).toMatchObject({
      value: 1200,
    });
    for (const id of ["lion_impale", "bex_shriek"]) {
      expect(results[id]["calc:dps"]).toMatchObject({ value: 300 });
      expect(results[id]["calc:effectiveDps"]).toMatchObject({ value: 225 });
    }
    for (const [name, expected] of [
      ["lion_impale", 62.5],
      ["bex_shriek", 12.5],
      ["lina_laguna_blade", 87.5],
      ["lina_dragon_slave", 37.5],
    ] as const) {
      const score = results[name]["calc:damage"];
      expect(score).toMatchObject({
        value: expected,
        factors: [{ axis: "adjustedOutput", count: 4 }],
        output: { mana: 115, interval: 12 },
      });
      expect(results[name]["calc:primary"]).toEqual(score);
    }
  });
  it("ties spells with equal net DPS and the same delivery even if totals differ", () => {
    const instant = "luna_lucent_beam";
    const overtime = "crystal_maiden_frostbite";
    const results = compare([
      ...[instant, overtime].flatMap((id) => [
        row(id, "AbilityCharges", "0"),
        row(id, "AbilityCooldown", "12"),
        row(id, "AbilityManaCost", "115"),
        row(id, "AbilityChannelTime", "0"),
        row(id, "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
      ]),
      row(instant, "beam_damage", "300"),
      row(overtime, "damage_per_second", "300"),
      row(overtime, "duration", "4"),
    ]);
    expect(results[instant]["calc:totalDamage"]).toMatchObject({ value: 300 });
    expect(results[overtime]["calc:totalDamage"]).toMatchObject({
      value: 1200,
    });
    for (const name of [instant, overtime]) {
      expect(results[name]["calc:damage"]).toMatchObject({
        value: 400 / 6,
        factors: [{ axis: "adjustedOutput", count: 6, value: 225 }],
        damage: { effectiveDps: 225 },
      });
    }
  });
  it.each([
    ["AbilityManaCost", "resources"],
    ["AbilityCooldown", "resources"],
    ["width", "delivery"],
    ["speed", "delivery"],
  ])(
    "preserves the three damage columns when %s conflicts",
    (field, reason) => {
      const results = compare([
        {
          ...row("lion_impale", field, "1"),
          attributeId: "conflict",
        },
      ]);
      expect(results.lion_impale["calc:damage"]).toEqual({
        role: "damage",
        reason,
      });
      expect(results.lion_impale["calc:primary"]).toEqual({
        role: "damage",
        reason,
      });
      expect(results.lion_impale["calc:totalDamage"]).toMatchObject({
        value: 300,
      });
      expect(results.lion_impale["calc:dps"]).toMatchObject({ value: 300 });
      expect(results.lion_impale["calc:effectiveDps"]).toMatchObject({
        value: 225,
      });
      expect(results.bex_shriek["calc:damage"]).toMatchObject({
        factors: [{ count: 3 }],
      });
    },
  );
  it("retains partial measurements and never ranks missing, unsupported or conflicting inputs as zero", () => {
    const results = compare([
      row(
        "earthshaker_fissure",
        "AbilityUnitDamageType",
        "DAMAGE_TYPE_UNKNOWN",
      ),
      {
        ...row("lion_impale", "AbilityUnitDamageType", "DAMAGE_TYPE_PURE"),
        attributeId: "conflict",
      },
    ]);
    for (const name of ["lion_impale", "earthshaker_fissure"]) {
      expect(results[name]["calc:dps"]).toHaveProperty("value");
      expect(results[name]["calc:effectiveDps"]).toMatchObject({
        reason: "damageType",
      });
      expect(results[name]["calc:damage"]).toMatchObject({
        reason: "damageType",
      });
    }
    expect(results.enigma_malefice["calc:totalDamage"]).toMatchObject({
      value: 300,
    });
    for (const key of ["dps", "effectiveDps", "damage"])
      expect(results.enigma_malefice["calc:" + key]).toMatchObject({
        reason: "timing",
      });
    expect(results.bex_shriek["calc:damage"]).toMatchObject({
      factors: [{ count: 3 }],
    });
  });
  it("upgrades old saved column order, precision, frozen column and bookmarked sort together", () => {
    const old = "calc:cycleDps";
    expect(
      parseCatalogTablePreferences(
        JSON.stringify({
          version: 1,
          columns: ["entity", old, "calc:dps"],
          decimals: { [old]: 3 },
          frozenThrough: old,
        }),
        "ability",
      ),
    ).toMatchObject({
      columns: ["entity", "calc:dps"],
      decimals: { "calc:dps": 3 },
      frozenThrough: "calc:dps",
    });
    expect(currentColumnKey("ability", old)).toBe("calc:dps");
    expect(currentColumnKey("hero", old)).toBe(old);
  });
});
