import { describe, expect, it } from "vitest";
import { getPurposeIndex, PURPOSE_RELEASES } from "@/data/ability-purposes";
import {
  buildAttributeEntries,
  type AttributeRelation,
} from "@/domain/attributes";
import { DEFAULT_PURPOSE, matchPurpose } from "@/domain/ability-purpose/filter";
import {
  activePurpose,
  type AbilityPurpose,
} from "@/domain/ability-purpose/model";
import {
  rateMeasures,
  type AbilityCalculation,
} from "@/domain/ability-purpose/ratings";
import { ROLE_KEYS } from "@/domain/ability-purpose/taxonomy";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import { translate } from "@/i18n/messages";
import {
  scenarioDamage,
  scenarioEffect,
} from "@/server/services/ability-scenarios";
import {
  damageRules,
  earlierDamage,
} from "@/server/services/ability-scenarios/damage";
import {
  effectRules,
  earlierEffects,
  initial742Effects,
} from "@/server/services/ability-scenarios/effects";
import {
  drain,
  evaluate,
  rising,
  curse,
  type Input,
} from "@/server/services/ability-scenarios/formula";
import {
  scenarioInput,
  type SourceFields,
} from "@/server/services/ability-scenarios/source";
import { addAbilityTableValues } from "@/server/services/ability-table-values";

const input =
  (values: Record<string, number>): Input =>
  (field) =>
    values[field];
const damage = (owner: string, values: Record<string, number>) =>
  scenarioDamage(owner, "7.42a", input(values), "magical")?.damage;

function row(
  owner: string,
  field: string,
  value: string,
  modifiers?: unknown,
): AttributeRelation {
  return {
    owner,
    field,
    value,
    modifiers,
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

function reader(
  owner: string,
  rows: AttributeRelation[],
  levels: Record<string, number>,
  level: StrengthLevel = "max",
  commit?: string,
) {
  const sources = new Map<string, SourceFields>();
  for (const relation of rows) {
    const fields = sources.get(relation.owner) ?? new Map();
    fields.set(relation.field, relation);
    sources.set(relation.owner, fields);
  }
  return scenarioInput(sources, levels, level, owner, commit);
}

describe("single-target scenarios", () => {
  it("uses missing health, available mana, and the increment over an ordinary 200 damage attack", () => {
    expect(
      damage("necrolyte_reapers_scythe", {
        damage_per_health: 0.9,
        AbilityCooldown: 95,
      }),
    ).toMatchObject({ total: 900, seconds: 1, formula: "(1000 × 0.9)" });
    expect(
      damage("antimage_mana_void", { mana_void_damage_per_mana: 1 })?.total,
    ).toBe(500);
    expect(
      damage("antimage_mana_break", {
        mana_per_hit: 490,
        mana_per_hit_pct: 8,
        percent_damage_per_burn: 50,
        AbilityCooldown: 0,
      }),
    ).toMatchObject({ total: 250, seconds: 1 });
    expect(
      damage("tusk_walrus_punch", {
        crit_multiplier: 300,
        bonus_damage: 50,
        AbilityCooldown: 8,
      }),
    ).toMatchObject({ total: 450, seconds: 1 });
    expect(
      damage("tidehunter_anchor_smash", { attack_damage: 120 })?.total,
    ).toBe(320);
  });

  it("caps random hits, distinguishes versions and uses active duration without waiting for the next trigger", () => {
    const storm = {
      damage: 100,
      num_explosions: 2,
      AbilityChannelTime: 6,
      explosion_interval: 1,
      AbilityCooldown: 4,
    };
    expect(damage("crystal_maiden_freezing_field", storm)).toMatchObject({
      total: 200,
      seconds: 6,
    });
    expect(
      scenarioDamage("crystal_maiden_freezing_field", "7.41", input(storm))
        ?.damage,
    ).toMatchObject({ total: 300, seconds: 6 });
    expect(
      damage("axe_counter_helix", {
        damage: 120,
        trigger_attacks: 4,
        AbilityCooldown: 0.3,
      }),
    ).toMatchObject({ total: 120, seconds: 1 });
    expect(
      damage("abaddon_frostmourne", {
        curse_duration: 3,
        curse_dps: 40,
        AbilityCooldown: 0,
      }),
    ).toMatchObject({ total: 120, seconds: 3 });
    expect(
      damage("leshrac_pulse_nova", { damage: 90, AbilityCooldown: 0 }),
    ).toMatchObject({ total: 450, seconds: 5 });
    expect(
      damage("kez_shodo_sai", {
        base_crit_pct: 200,
        sai_proc_vuln_chance: 25,
        AbilityCooldown: 16,
      }),
    ).toMatchObject({ total: 50, seconds: 1 });
  });

  it("re-evaluates current health each tick, caps ramps and bounds bad intervals", () => {
    const burn = damage("winter_wyvern_arctic_burn", {
      percent_damage: 10,
      damage_duration: 3,
      tick_rate: 0.5,
    });
    expect(burn?.total).toBeCloseTo(
      (1000 * (1 - (1 - 0.05 * 0.75) ** 6)) / 0.75,
    );
    expect(evaluate(rising(10, 25, 4, 1), input({}))?.value).toBe(
      10 + 20 + 25 + 25,
    );
    expect(evaluate(curse(10, 4, 2, 50, 1), input({}))?.value).toBe(
      20 + 160 + 20 + 250,
    );
    for (const term of [
      drain(10, 5, 3, 0, 1),
      drain(0, 10, 5, 0.000001, 1),
      rising(2, 7, 10, -1),
      curse(10, 4, 1.2, 30, 1),
    ])
      expect(evaluate(term, input({}))).toBeUndefined();
  });

  it("rejects invalid triggers, keeps zero damage and accepts hits without a cooldown", () => {
    expect(
      damage("not_reviewed", { damage: 400, AbilityCooldown: 1 }),
    ).toBeUndefined();
    expect(
      damage("necrolyte_reapers_scythe", { AbilityCooldown: 95 }),
    ).toBeUndefined();
    expect(
      damage("necrolyte_reapers_scythe", { damage_per_health: -1 }),
    ).toBeUndefined();
    expect(
      damage("axe_counter_helix", { damage: 200, trigger_attacks: 0 }),
    ).toBeUndefined();
    expect(
      damage("axe_counter_helix", { damage: 200, trigger_attacks: 3 })?.seconds,
    ).toBe(1);
    expect(
      damage("mirana_celestial_quiver", {
        bonus_damage: 5,
        AbilityCharges: 2,
        AbilityCooldown: 1,
      })?.seconds,
    ).toBe(1);
    expect(
      damage("necrolyte_reapers_scythe", {
        damage_per_health: 0,
        AbilityCooldown: 95,
      }),
    ).toMatchObject({ total: 0, seconds: 1 });
  });
});

describe("versioned dependencies and progression", () => {
  it("does not substitute the parent skill's level for Lucent Beam or score a missing dependency", () => {
    const id = "luna_eclipse",
      beam = "luna_lucent_beam";
    const rows = [
      row(id, "beams", "6 / 9 / 12"),
      row(id, "hit_count", "5"),
      row(beam, "beam_damage", "75 / 150 / 225 / 300"),
    ];
    const levels = { [id]: 3, [beam]: 4 };
    const read = (level: StrengthLevel) =>
      scenarioDamage(id, "7.42a", reader(id, rows, levels, level))?.damage
        .total;
    expect(read("max")).toBe(1500);
    expect(read(2)).toBe(750);
    expect(
      scenarioDamage(id, "7.42a", reader(id, rows.slice(0, 2), levels)),
    ).toBeUndefined();
    expect(
      scenarioDamage(id, "7.42a", reader(id, rows, { [id]: 3 })),
    ).toBeUndefined();
  });

  it("uses level 15 growth with explicit intervals and never adds optional talents", () => {
    const id = "mirana_celestial_quiver";
    const rows = [
      row(id, "bonus_damage", "5", [
        { key: "hero_levelup", value: "+3" },
        { key: "special_bonus_unique_mirana_quiver_damage", value: "+50" },
      ]),
      row(id, "AbilityCharges", "2"),
      row(id, "AbilityChargeRestoreTime", "7"),
    ];
    const read = () =>
      scenarioDamage(id, "7.42a", reader(id, rows, { [id]: 1 }))?.damage;
    expect(read()).toMatchObject({ total: 47, seconds: 1 });
    rows[0] = row(id, "bonus_damage", "5", [
      { key: "hero_levelup", value: "+3" },
      { key: "levelup_interval", value: "5" },
    ]);
    expect(read()?.total).toBe(11);
    rows[0] = row(id, "bonus_damage", "5", [
      { key: "hero_levelup", value: "+3" },
      { key: "levelup_interval", value: "0" },
    ]);
    expect(read()).toBeUndefined();
    const growth = "life_stealer_ghoul_frenzy";
    const gain = row(growth, "attack_speed_bonus", "未提供", [
      { key: "hero_levelup", value: "+4" },
    ]);
    expect(
      scenarioEffect(
        growth,
        "empower",
        "7.42a",
        1,
        reader(growth, [gain], { [growth]: 1 }),
      ),
    ).toMatchObject({ measures: [{ axis: "attackSpeed", value: 56 }] });
  });

  it("uses eight elemental ranks, parent-level gates and reviewed extra ranks only", () => {
    const id = "invoker_deafening_blast";
    const read = reader(
      id,
      [row(id, "damage", "1 / 2 / 3 / 4 / 5 / 6 / 7 / 8 / 9")],
      { [id]: 1 },
    );
    expect(read("damage")).toBeUndefined();
    expect(scenarioDamage(id, "7.42a", read)?.damage.total).toBe(8);
    const roll = "pangolier_rollup";
    const rollRead = reader(
      roll,
      [row(roll, "stun_duration", "1 / 1.25 / 1.5")],
      { [roll]: 1, pangolier_gyroshell: 3 },
    );
    expect(scenarioEffect(roll, "disable", "7.42a", 1, rollRead)).toMatchObject(
      { measures: [{ axis: "stun", value: 1.5 }] },
    );
    const wolves = "lycan_summon_wolves",
      unit = "lycan_summon_wolves_critical_strike";
    const unitRead = reader(
      wolves,
      [row(unit, "maim_attack_speed", "10 / 20 / 30 / 40 / 50 / 60")],
      { [wolves]: 4, [unit]: 6 },
    );
    expect(scenarioEffect(wolves, "disable", "7.42a", 3, unitRead)).toEqual({
      inactive: true,
    });
    expect(
      scenarioEffect(wolves, "disable", "7.42a", 4, unitRead),
    ).toMatchObject({ measures: [{ axis: "attackSlow", value: 40 }] });
  });

  it("binds attribute conversions to the exact release and keeps the 7.42 unit dependency local", () => {
    const id = "pudge_innate_graft_flesh";
    const hp = (commit: string) =>
      scenarioEffect(
        id,
        "protect",
        "7.42a",
        1,
        reader(
          id,
          [row(id, "flesh_heap_strength_buff_amount", "2")],
          { [id]: 1 },
          "max",
          commit,
        ),
      );
    expect(hp(PURPOSE_RELEASES[0].sourceCommit)).toMatchObject({
      measures: [{ axis: "health", value: 44 }],
    });
    expect(hp(PURPOSE_RELEASES[3].sourceCommit)).toMatchObject({
      measures: [{ axis: "health", value: 40 }],
    });
    expect(hp("unknown")).toBeUndefined();
    const spell = "beastmaster_summon_thunderhide",
      unit = "big_thunder_lizard_slam";
    const read = reader(spell, [row(unit, "hero_duration", "3")], {
      [spell]: 1,
      [unit]: 1,
    });
    expect(scenarioEffect(spell, "disable", "7.42", 1, read)).toMatchObject({
      measures: [{ axis: "slowTime", value: 3 }],
    });
    expect(scenarioEffect(spell, "disable", "7.42a", 1, read)).toBeUndefined();
  });
});

describe("role comparisons and the underlying review", () => {
  it("resolves a conditional factor before it can compete with its raw cap, even with one requested column", () => {
    const id = "mirana_arrow",
      other = "axe_berserkers_call";
    const purposes = new Map<string, AbilityPurpose>(
      [id, other].map((o) => [o, activePurpose({ tags: ["stun"] })]),
    );
    const entries = buildAttributeEntries([
      ...[row(id, "arrow_max_stun", "5"), row(other, "stun_duration", "3")].map(
        (r) => ({ ...r, labelZh: "眩晕时间" }),
      ),
      row(id, "arrow_min_stun", "0.01"),
      row(id, "arrow_max_stunrange", "1500"),
      row(id, "arrow_width", "115"),
      row(id, "arrow_speed", "900"),
      row(other, "duration", "3"),
      row(other, "radius", "300"),
      ...[id, other].flatMap((o) => [
        row(o, "AbilityCastPoint", "0.3"),
        row(o, "AbilityChannelTime", "0"),
        row(o, "AbilityCooldown", "14"),
        row(o, "AbilityManaCost", "110"),
        row(o, "AbilityCharges", "0"),
      ]),
    ]);
    function rating(benchmark?: "7.42a") {
      const values: Record<string, Record<string, AbilityCalculation>> = {};
      addAbilityTableValues(
        entries,
        purposes,
        new Set(["calc:disable"]),
        values,
        { level: "max", levels: { [id]: 4, [other]: 4 }, benchmark },
      );
      return values[id]["calc:disable"];
    }
    expect(rating()).toMatchObject({
      value: 75,
      factors: [{ axis: "controlSeconds", count: 2 }],
      impact: { terms: [{ key: "dStun", value: 5 }] },
    });
    expect(rating("7.42a")).toMatchObject({
      value: 25,
      factors: [{ axis: "controlSeconds", count: 2 }],
      impact: { terms: [{ key: "dStun", value: 2 }] },
    });
  });

  it("uses the same 600-unit travel for a skill's damage and control, with a cap", () => {
    const id = "dark_seer_normal_punch";
    const fields = {
      max_distance: 1100,
      max_stun: 1.25,
      knockback_distance: 350,
      max_damage: 400,
      AbilityCooldown: 10,
    };
    for (const cap of [1100, 450]) {
      const params = { ...fields, max_distance: cap };
      const ratio = cap === 450 ? 1 : 600 / 1100;
      expect(damage(id, params)?.total).toBeCloseTo(400 * ratio);
      expect(
        scenarioEffect(id, "disable", "7.42a", 1, input(params)),
      ).toMatchObject({
        measures: [
          { axis: "stun", value: 1.25 * ratio },
          { axis: "push", value: 350 * ratio },
        ],
      });
    }
    const plasma = {
      slow_min: 5,
      slow_max: 40,
      damage_min: 50,
      damage_max: 185,
      radius: 700,
    };
    expect(
      scenarioEffect(
        "razor_plasma_field",
        "disable",
        "7.42a",
        4,
        input(plasma),
      ),
    ).toMatchObject({ measures: [{ axis: "slow", value: 35 }] });
    expect(damage("razor_plasma_field", plasma)?.total).toBeCloseTo(
      2 * (50 + (135 * 6) / 7),
    );
    const aura = input({
      spell_lifesteal: 3,
      spell_lifesteal_close: 17,
      close_radius: 150,
      max_radius: 800,
    });
    expect(
      scenarioEffect("queenofpain_succubus", "protect", "7.42a", 1, aura)
        ?.measures?.[0].value,
    ).toBeCloseTo(3 + (14 * 200) / 650);
  });

  it("preserves the earlier warp root when estimating displacement and uses the parent rank for resistance loss", () => {
    const grenade = input({
      AbilityCastRange: 700,
      warp_distance_factor: 0.6,
      debuff_duration: 3,
    });
    expect(
      scenarioEffect("tinker_warp_grenade", "disable", "7.41", 1, grenade),
    ).toMatchObject({
      measures: [
        { axis: "root", value: 3 },
        { axis: "push", value: 60 },
      ],
    });
    expect(
      scenarioEffect("tinker_warp_grenade", "disable", "7.42a", 1, grenade),
    ).toMatchObject({
      measures: [
        { axis: "push", value: 60 },
        { axis: "slowTime", value: 3 },
      ],
    });
    const id = "keeper_of_the_light_radiant_bind";
    const fields = [
      row(id, "slow", "10"),
      row(id, "magic_resistance", "16 / 24 / 32"),
    ];
    const atMax = reader(id, fields, {
      [id]: 1,
      keeper_of_the_light_spirit_form: 3,
    });
    expect(scenarioEffect(id, "disable", "7.42a", 1, atMax)).toMatchObject({
      measures: [
        { axis: "slow", value: 60 },
        { axis: "magicLoss", value: 32 },
      ],
    });
    const missing = reader(id, fields, { [id]: 1 });
    expect(scenarioEffect(id, "disable", "7.42a", 1, missing)).toBeUndefined();
  });

  it("respects a required ability unlock, omits optional upgrades and discards ambiguous damage inputs", () => {
    const a = "necrolyte_reapers_scythe",
      b = "tusk_walrus_kick",
      c = "rubick_telekinesis";
    const release = PURPOSE_RELEASES[3];
    const idx = getPurposeIndex(release)!;
    const purposes = new Map([a, b, c].map((o) => [o, idx.get(o)!]));
    const rows = [
      row(a, "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
      row(b, "AbilityUnitDamageType", "DAMAGE_TYPE_MAGICAL"),
      ...[a, b].flatMap((owner) => [
        row(owner, "AbilityCharges", "0"),
        row(owner, "AbilityChannelTime", "0"),
        row(owner, "AbilityManaCost", "115"),
      ]),
      row(a, "damage_per_health", "0.7 / 0.8 / 0.9"),
      row(a, "AbilityCooldown", "95"),
      row(b, "damage", "550"),
      row(b, "AbilityCooldown", "12"),
      row(c, "landing_damage", "300"),
    ];
    function project(
      level: StrengthLevel,
      standard = true,
      extra: AttributeRelation[] = [],
    ) {
      const values: Record<string, Record<string, AbilityCalculation>> = {};
      addAbilityTableValues(
        buildAttributeEntries([...rows, ...extra]),
        purposes,
        new Set(["calc:damage", "calc:totalDamage"]),
        values,
        {
          level,
          levels: { [a]: 3, [b]: 1, [c]: 4 },
          benchmark: standard ? release.benchmark : undefined,
        },
      );
      return values;
    }
    const values = project("max");
    expect(values[b]["calc:damage"]).toMatchObject({
      scenario: { unlock: "scepter" },
      factors: [{ axis: "adjustedOutput", value: 371.25, count: 2 }],
      damage: { effectiveDps: 412.5 },
    });
    expect(values[c]["calc:damage"]).toMatchObject({ reason: "base" });
    expect(project("max", false)[b]["calc:damage"]).toMatchObject({
      reason: "base",
    });
    const second = project(2);
    expect(second[b]["calc:damage"]).toMatchObject({ reason: "level" });
    expect(second[a]["calc:damage"]).toMatchObject({ reason: "sample" });
    expect(second[a]["calc:totalDamage"]).toMatchObject({ value: 800 });
    const duplicate = {
      ...row(a, "damage_per_health", "99"),
      attributeId: "conflict",
    };
    expect(
      project("max", true, [duplicate])[a]["calc:totalDamage"],
    ).toMatchObject({ reason: "damage" });
  });

  it("uses the shared health, distance, stacks, orbs, mana and experience inputs across all roles", () => {
    const read = input({
      backtrack_time: 2,
      backtrack_duration: 2,
      stack_limit: 6,
      damage_limit: 50,
      roared_bonus_armor: 5,
      move_slow_per_stack: 10,
      bonus_damage_per_stack: 40,
      duration: 4,
      mana_per_second: 180,
      mp_restore: 16,
      xp_pct: 153,
    });
    const effect = (
      id: string,
      role: Parameters<typeof scenarioEffect>[1],
      r = read,
    ) => scenarioEffect(id, role, "7.42a", 4, r);
    expect(effect("disruptor_glimpse", "disable")).toMatchObject({
      measures: [{ axis: "push", value: 600 }],
    });
    expect(effect("faceless_void_time_walk", "protect")).toMatchObject({
      measures: [{ axis: "heal", value: 300 }],
    });
    expect(effect("primal_beast_uproar", "disable")).toMatchObject({
      measures: [{ axis: "slow", value: 30 }],
    });
    expect(effect("primal_beast_uproar", "protect")).toMatchObject({
      measures: [{ axis: "armor", value: 15 }],
    });
    expect(effect("primal_beast_uproar", "empower")).toMatchObject({
      measures: [{ axis: "attack", value: 120 }],
    });
    expect(
      effect("ringmaster_the_box", "mobility", input({ invis_duration: 2 })),
    ).toMatchObject({ measures: [{ axis: "traversal", value: 2 }] });
    expect(
      effect(
        "bloodseeker_thirst",
        "intel",
        input({ visibility_threshold_pct: 25 }),
      ),
    ).toMatchObject({
      measures: [
        { axis: "observations", value: 1 },
        { axis: "sightTime", value: 5 },
      ],
    });
    expect(effect("lion_mana_drain", "empower")).toMatchObject({
      measures: [{ axis: "manaBudget", value: 500 }],
    });
    expect(effect("night_stalker_midnight_feast", "empower")).toMatchObject({
      replaces: "manaPct",
      measures: [{ axis: "manaBudget", value: 240 }],
    });
    expect(effect("lich_death_charge", "growth")).toMatchObject({
      measures: [{ axis: "xp", value: 153 }],
    });
    const id = "invoker_forge_spirit";
    const spell = reader(
      id,
      [row(id, "spirit_damage", "16 / 20 / 24 / 28 / 32 / 36 / 40 / 44 / 48")],
      { [id]: 1 },
    );
    expect(scenarioEffect(id, "forces", "7.42a", 1, spell)).toMatchObject({
      measures: [{ axis: "unitAttack", value: 44 }],
    });
    const ranked = rateMeasures(
      new Map([
        ["fast", [{ axis: "revival", value: 1 }]],
        ["slow", [{ axis: "revival", value: 3 }]],
      ]),
    );
    expect(ranked.get("fast")?.[0].percentile).toBe(75);
  });

  it("pins every current scenario to a reviewed role and translates each version's rationale", () => {
    for (const release of PURPOSE_RELEASES.slice(0, 4)) {
      const index = getPurposeIndex(release)!;
      expect(release.benchmark).toBeDefined();
      const entry = index.get("rubick_telekinesis");
      expect(
        matchPurpose(entry, { ...DEFAULT_PURPOSE, roles: ["damage"] }),
      ).toBeNull();
      expect(
        matchPurpose(entry, {
          ...DEFAULT_PURPOSE,
          roles: ["damage"],
          scope: "upgraded",
        }),
      ).toBeTruthy();
      expect(entry).toMatchObject({
        main: "disable",
        branches: expect.arrayContaining([
          expect.objectContaining({
            talentLevel: 20,
            tags: ["hit"],
            wave: true,
          }),
        ]),
      });
    }
    const latest = getPurposeIndex(PURPOSE_RELEASES[3])!;
    for (const role of ROLE_KEYS) {
      const rules = role === "damage" ? damageRules : effectRules[role]!;
      let base = 0,
        granted = 0;
      for (const name of Object.keys(rules)) {
        const ability = latest.get(name);
        expect(
          matchPurpose(ability, {
            ...DEFAULT_PURPOSE,
            scope: "upgraded",
            roles: [role],
          }),
          name + " " + role,
        ).toBeTruthy();
        if (matchPurpose(ability, { ...DEFAULT_PURPOSE, roles: [role] }))
          base++;
        else granted++;
      }
      if (role === "damage") expect([base, granted]).toEqual([177, 40]);
    }
    for (const group of [
      damageRules,
      earlierDamage,
      ...[effectRules, earlierEffects, initial742Effects].flatMap((v) =>
        Object.values(v),
      ),
    ]) {
      for (const { note } of Object.values(group)) {
        expect(note.trim()).not.toBe("");
        expect(translate("en", note), note).not.toMatch(/[\u4e00-\u9fff]/u);
      }
    }
  });
});
