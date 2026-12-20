import { describe, expect, it } from "vitest";
import { getPurposeIndex, PURPOSE_RELEASES } from "@/data/ability-purposes";
import { resolveEffects } from "@/domain/ability-purpose/model";
import { PURPOSE_TAGS } from "@/domain/ability-purpose/taxonomy";
import {
  IMPACT_AXIS,
  IMPACT_LABELS,
  IMPACT_SCALES,
  impactValue,
  type Impact,
  type ImpactRole,
} from "@/domain/ability-purpose/impact";
import { rateMeasures, type Measure } from "@/domain/ability-purpose/ratings";
import {
  impactRules,
  roleImpact,
} from "@/server/services/ability-scenarios/impact";
import {
  scenarioInput,
  type SourceFields,
} from "@/server/services/ability-scenarios/source";
import type { AttributeRelation } from "@/domain/attributes";
import { translate } from "@/i18n/messages";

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

function evaluate(
  role: ImpactRole,
  owner: string,
  axes: Partial<Record<Measure["axis"], number>>,
  changes: Record<string, string | number> = {},
  linked?: Map<string, SourceFields>,
) {
  const [cd, mana] = role === "growth" ? [10, 0] : IMPACT_SCALES[role];
  const rows = fields(owner, {
    AbilityCooldown: cd,
    AbilityManaCost: mana,
    AbilityCharges: 0,
    AbilityCastPoint: 0,
    AbilityChannelTime: 0,
    ...changes,
  });
  const sources = new Map(linked);
  sources.set(owner, rows);
  const levels = Object.fromEntries([...sources.keys()].map((id) => [id, 4]));
  return roleImpact({
    owner,
    role,
    sources,
    level: 4,
    read: scenarioInput(sources, levels, "max", owner),
    tags: [],
    standard: true,
    measures: Object.entries(axes).map(([axis, value]) => ({
      axis: axis as Measure["axis"],
      value,
    })),
  });
}
function run(...args: Parameters<typeof evaluate>): Impact {
  const result = evaluate(...args);
  if (typeof result === "string") throw new Error(args[1] + ": " + result);
  return result;
}
const value = (...args: Parameters<typeof evaluate>) =>
  impactValue(run(...args));

describe("role-specific comparisons", () => {
  it("covers each eligible skill once per role, including retired versions and independently unlocked abilities", () => {
    let total = 0;
    for (const role of Object.keys(IMPACT_AXIS) as ImpactRole[]) {
      const ids = new Set<string>();
      for (const release of PURPOSE_RELEASES) {
        if (!release.benchmark) continue;
        for (const [id, purpose] of getPurposeIndex(release)!) {
          if (purpose.status !== "active") continue;
          const effect = resolveEffects(purpose, new Set(purpose.requires));
          if (effect?.tags.some((key) => PURPOSE_TAGS[key].role === role))
            ids.add(id);
        }
      }
      expect(new Set(Object.keys(impactRules[role])), role).toEqual(ids);
      total += ids.size;
    }
    expect(total).toBe(1030);
  });
  it("defines every adjustable term and unit in both languages with matching arguments", () => {
    for (const text of Object.values(IMPACT_LABELS)) {
      const en = translate("en", text);
      expect(en, text).not.toMatch(/\p{Script=Han}/u);
      expect(en.match(/\{\w+\}/g)?.sort(), text).toEqual(
        text.match(/\{\w+\}/g)?.sort(),
      );
    }
  });
  it("declines unknown, contradictory and incomplete inputs without treating missing as zero", () => {
    expect(evaluate("mobility", "unreviewed", { distance: 1000 })).toBe(
      "effect",
    );
    expect(
      evaluate("protect", "abaddon_aphotic_shield", { barrierTime: 12 }),
    ).toBe("effect");
    expect(
      evaluate(
        "disable",
        "lion_impale",
        { stun: 2 },
        { width: 0, speed: 1100 },
      ),
    ).toBe("effect");
    expect(
      evaluate(
        "mobility",
        "antimage_blink",
        { distance: 950 },
        { AbilityManaCost: "10%" },
      ),
    ).toBe("resources");
    expect(
      evaluate(
        "mobility",
        "antimage_blink",
        { distance: 950 },
        { AbilityCharges: 2, AbilityChargeRestoreTime: 0 },
      ),
    ).toBe("resources");
    expect(
      evaluate("empower", "witch_doctor_voodoo_switcheroo", { buffTime: 2.5 }),
    ).toBe("effect");
  });
  it("compares adjusted values once and gives exact ties the same midrank", () => {
    const first = value("mobility", "antimage_blink", { distance: 1000 });
    const second = value("mobility", "queenofpain_blink", { distance: 1000 });
    const third = value(
      "mobility",
      "antimage_blink",
      { distance: 1100 },
      { AbilityCooldown: 60, AbilityManaCost: 220 },
    );
    expect([first, second]).toEqual([1000, 1000]);
    expect(third).toBeLessThan(first);
    const samples = new Map(
      [first, second, third].map((n, i) => [
        String(i),
        [{ axis: IMPACT_AXIS.mobility, value: n }],
      ]),
    );
    const scores = rateMeasures(samples);
    expect(scores.get("0")).toEqual(scores.get("1"));
    expect(scores.get("0")).toMatchObject([
      { percentile: expect.closeTo(200 / 3), count: 3 },
    ]);
    expect(scores.get("2")).toMatchObject([
      { percentile: expect.closeTo(50 / 3) },
    ]);
  });
  it("discounts overlapping disables and separates new phases, area, prediction and immunity", () => {
    const root = run("disable", "crystal_maiden_frostbite", { root: 2 });
    expect(root.base).toBeCloseTo(2 * (0.55 + (1 - 0.55) * 0.4));
    expect(root.modifiers).toContainEqual({ key: "dOverlap", value: 1 });
    const fissure = run(
      "disable",
      "earthshaker_fissure",
      { stun: 2, blockTime: 4 },
      { fissure_radius: 200 },
    );
    expect(fissure.base).toBeCloseTo(2 + 2 * 0.32);
    const line = (width: number, speed: number, immune = false) =>
      value(
        "disable",
        "lion_impale",
        { stun: 2 },
        {
          width,
          speed,
          SpellImmunityType: immune
            ? "SPELL_IMMUNITY_ENEMIES_YES"
            : "SPELL_IMMUNITY_ENEMIES_NO",
        },
      );
    expect(line(200, 900)).toBeGreaterThan(line(100, 900));
    expect(line(200, 1800)).toBeGreaterThan(line(200, 900));
    expect(line(200, 900, true)).toBeCloseTo(1.12 * line(200, 900));
    expect(
      run(
        "disable",
        "slardar_amplify_damage",
        { armorLoss: 20 },
        { duration: 20 },
      ).base,
    ).toBeLessThan(3);
  });
  it("weights the area where control takes effect independently of the damage share", () => {
    const frost = run(
      "disable",
      "lich_frost_nova",
      { slow: 25, attackSlow: 60 },
      { AbilityDuration: 4, radius: 400 },
    );
    expect(frost.modifiers).toContainEqual({
      key: "team",
      args: [400],
      value: 1.3,
    });
    const flurry = run(
      "disable",
      "marci_unleash",
      { slow: 30 },
      {
        pulse_debuff_duration: 2,
        pulse_attack_slow_pct: 100,
        pulse_radius: 800,
      },
    );
    expect(flurry.aim?.kind).toBe("attack");
    expect(flurry.modifiers.some((m) => m.key === "team")).toBe(false);
  });
  it("keeps secondary effects separate from the main stun and averages complete day and night casts", () => {
    const roar = (stun: number) =>
      run(
        "disable",
        "beastmaster_primal_roar",
        { stun },
        {
          damage_radius: 200,
          push_distance: 350,
          slow_duration: 2,
          slow_movement_speed_pct: -50,
          slow_attack_speed_pct: -85,
        },
      );
    const main = roar(4);
    const side = (0.45 / 2) * (0.6 + 2 * (0.225 + (1 - 0.225) * 0.2));
    expect(main.base).toBeCloseTo(4 + side);
    expect(impactValue(main) - impactValue(roar(2))).toBeCloseTo(2);
    const howl = run(
      "disable",
      "lycan_howl",
      { armorLoss: 5, attackLoss: 30 },
      { howl_duration: 4, radius: 400 },
    );
    expect(impactValue(howl)).toBeCloseTo((howl.base * (1.3 * 0.9 + 1.6)) / 2);
  });
  it("accounts for disarm, magic vulnerability and movement on one target without crediting the enemy save", () => {
    const slug = run(
      "disable",
      "muerta_spectral_slug",
      { slow: 30 },
      { duration: 2, bonus_spell_damage_pct: -20, knockback_distance: 350 },
    );
    expect(slug.base).toBeCloseTo(2 * (1 - 0.6 * (1 - 0.135) * 0.9) + 0.6);
    expect(value("protect", "muerta_spectral_slug", { saveTime: 2 })).toBe(0);
    const trail = run(
      "disable",
      "grimstroke_ink_trail",
      { weakenTime: 4 },
      { damage_reduction: 12 },
    );
    expect(trail.terms).toMatchObject([
      { key: "dDamage", value: expect.closeTo(0.384) },
    ]);
  });
  it("prices the active parry in both roles even though the damage event is passive", () => {
    const active = { AbilityCooldown: 6, AbilityManaCost: 0 };
    const parry = run("protect", "kez_shodo_sai", { saveTime: 1.5 }, active);
    const stun = run("disable", "kez_shodo_sai", { stun: 0.4 }, active);
    for (const trace of [parry, stun])
      expect(trace.resource).toMatchObject({
        interval: 6,
        cost: "cast",
        recovery: "cast",
      });
  });
  it("caps protection against the correct threat, distinguishes strong dispels and the beneficiary", () => {
    const shield = run("protect", "abaddon_aphotic_shield", {
      shield: 1000,
      barrierTime: 2,
    });
    expect(shield.base).toBe((750 * 2) / 5 + 90 * 2);
    expect(impactValue(shield)).toBeCloseTo(480 * 1.12);
    expect(
      value(
        "protect",
        "ember_spirit_flame_guard",
        { shield: 1000, barrierTime: 12 },
        { shield_pct_absorb: 70 },
      ),
    ).toBe(210);
    const converted = run("protect", "abaddon_borrowed_time", { saveTime: 6 });
    expect(converted.terms).toMatchObject([
      { key: "converted", value: 750 },
      { key: "heal", value: 750 },
      { key: "strongCleanse", value: 180 },
    ]);
    const a = value("protect", "skeleton_king_reincarnation", { revival: 2 });
    expect(a).toBeGreaterThan(
      value("protect", "skeleton_king_reincarnation", { revival: 5 }),
    );
  });
  it("discounts movement setup and uses the refill interval of charged spells", () => {
    expect(
      run("mobility", "abaddon_death_coil", { speedPct: 60, hasteTime: 1 })
        .base,
    ).toBe(200);
    const jump = (delay: number) =>
      value(
        "mobility",
        "antimage_blink",
        { distance: 1200 },
        { AbilityCastPoint: delay },
      );
    expect(jump(0)).toBe(1200);
    expect(jump(1)).toBe(900);
    expect(value("mobility", "furion_teleportation", { warp: 3 })).toBeCloseTo(
      (2400 * 0.85) / 2,
    );
    const c = run(
      "mobility",
      "antimage_blink",
      { distance: 1200 },
      { AbilityCooldown: 5, AbilityCharges: 2, AbilityChargeRestoreTime: 45 },
    );
    expect(c.resource).toMatchObject({
      recovery: "charge",
      interval: 45,
      cooldownFactor: expect.closeTo(0.83),
    });
    expect(impactValue(c)).toBe(996);
  });
  it("uses effective vision time, area, detection and fade independently", () => {
    const sight = (sight: number, sightTime: number) =>
      value("intel", "sniper_shrapnel", { sight, sightTime });
    expect(sight(400, 15)).toBe(7.5);
    expect(sight(800, 15)).toBeGreaterThan(sight(400, 15));
    expect(sight(400, 60)).toBeLessThan(2 * sight(400, 30));
    expect(
      value("intel", "zuus_lightning_bolt", { sight: 400, sightTime: 15 }),
    ).toBeCloseTo(7.5 * 1.45);
    expect(
      value("intel", "weaver_shukuchi", { stealth: 5 }, { fade_time: 0.2 }),
    ).toBeGreaterThan(
      value("intel", "weaver_shukuchi", { stealth: 5 }, { fade_time: 1 }),
    );
    expect(
      run(
        "intel",
        "oracle_prognosticate",
        { observations: 2 },
        { AbilityBehavior: "DOTA_ABILITY_BEHAVIOR_PASSIVE" },
      ).resource,
    ).toMatchObject({ recovery: "continuous", interval: 0, mana: 0 });
  });
  it("combines attacks, durability, lifetime and control before comparing forces", () => {
    const stats = { unitAttack: 60, unitHealth: 500, unitTime: 20 };
    expect(value("forces", "warlock_rain_of_chaos", stats)).toBe(1);
    expect(value("forces", "venomancer_plague_ward", stats)).toBe(0.8);
    expect(
      value("forces", "warlock_rain_of_chaos", { ...stats, unitTime: 60 }),
    ).toBe(1.5);
    expect(
      value("forces", "warlock_rain_of_chaos", { ...stats, unitTime: 120 }),
    ).toBe(1.5);
    const pack = (count: number) =>
      value("forces", "visage_summon_familiars", { ...stats, count });
    expect(pack(3) / pack(1)).toBeCloseTo(3 ** 0.8);
    expect(pack(3)).toBeLessThan(pack(1) * 3);
    expect(
      evaluate("forces", "visage_summon_familiars", { ...stats, count: 0 }),
    ).toBe("effect");
  });
  it("uses extra attacks at the new damage once, applies hit caps and subtracts displaced attacks", () => {
    const alacrity = value("empower", "invoker_alacrity", {
      attack: 80,
      attackSpeed: 85,
      buffTime: 20,
    });
    expect(alacrity).toBeCloseTo((((280 * 1.5 - 200) * 5) / 1.9) * 1.12);
    expect(
      value(
        "empower",
        "ursa_overpower",
        { attackSpeed: 170 },
        { max_attacks: 3 },
      ),
    ).toBeCloseTo((1.5 * 200) / 1.9);
    const ward = "witch_doctor_death_ward";
    const summon = (type: string) =>
      value(
        "empower",
        "witch_doctor_voodoo_switcheroo",
        { buffTime: 2.5 },
        {},
        new Map([
          [ward, fields(ward, { damage: 120, AbilityUnitDamageType: type })],
        ]),
      );
    expect(summon("DAMAGE_TYPE_PURE")).toBeCloseTo(
      (3 * 120 - (2.5 * 200) / 1.9) * 0.75,
    );
    expect(summon("DAMAGE_TYPE_PHYSICAL")).toBe(0);
  });
  it("counts actual opportunities and stack losses over ten minutes without a second cost multiplier", () => {
    const income = (cd: number) =>
      value(
        "growth",
        "doom_bringer_devour",
        { gold: 140 },
        { AbilityCooldown: cd },
      );
    expect([income(10), income(65), income(120)]).toEqual([14, 12.6, 7]);
    expect(
      evaluate(
        "growth",
        "doom_bringer_devour",
        { gold: 140 },
        { AbilityCooldown: 0 },
      ),
    ).toBe("effect");
    expect(
      value(
        "growth",
        "lich_death_charge",
        { xpPct: 69 },
        { AbilityChargeRestoreTime: 120 },
      ),
    ).toBe((5 * 69) / 200);
    expect(
      value("growth", "riki_backstab", { xp: 300 }, { bonus_xp_assist: 50 }),
    ).toBe(650 / 200);
    const souls = run(
      "growth",
      "nevermore_necromastery",
      { damageGain: 2.6 },
      {
        necromastery_max_souls: 20,
        souls_per_hero_kill: 4,
        souls_per_kill: 1,
        soul_release_tooltip: 30,
      },
    );
    expect(impactValue(souls)).toBeCloseTo((14 * 2.6) / 5);
    expect(souls).not.toHaveProperty("resource");
  });
});
