import { B } from "@/domain/ability-purpose/benchmark";
import { type ImpactKey } from "@/domain/ability-purpose/impact";
import {
  coverageFactor,
  deliveryFactors,
} from "@/domain/ability-purpose/output";
import { physicalDamageMultiplier } from "@/domain/attribute-mechanics";
import { delivery as resolveDelivery } from "../output";
import { type Delivery } from "../output-delivery";
import { damageFactor } from "../mitigation";
import { type Expr, other, unit, rank, orb, add } from "../formula";
import {
  type Context,
  type Rules,
  clamp,
  constant,
  everyAttack,
  everySpell,
  unavailable,
} from "./common";

// Relative loss of agency while active. Use only effects on the same target.
// A disarm prevents attacks; reducing attack speed at the same time gets no
// extra credit. Effects at later stages start on their own timeline.
type Part = {
  key: ImpactKey;
  t: number;
  w: number;
  a?: number;
  start?: number;
  group?: string;
};
const strength = {
  dStun: 1,
  dHold: 1,
  dKnock: 0.45,
  dForce: 0.9,
  dFear: 0.95,
  dHex: 0.95,
  dTaunt: 0.85,
  dSleep: 0.85,
  dBanish: 0.75,
  dRoot: 0.55,
  dSilence: 0.65,
  dDisarm: 0.4,
  dLeash: 0.32,
  dBreak: 0.35,
  dMute: 0.35,
  dBlock: 0.32,
  dPurge: 0.28,
};
function stop(key: keyof typeof strength, t: number, start = 0): Part {
  return {
    key,
    t,
    start,
    w: strength[key],
    group:
      key === "dDisarm"
        ? "attacks"
        : key === "dRoot" || key === "dKnock"
          ? "movement"
          : undefined,
  };
}
const stun = (c: Context) => stop("dStun", c.m("stun"));
const root = (c: Context) => stop("dRoot", c.m("root"));
const silence = (c: Context) => stop("dSilence", c.m("silence"));
const lock = (c: Context, k: keyof typeof strength) => stop(k, c.m("lock"));
const secs = (c: Context) => c.n("duration");
const weak = (c: Context) => c.m("weakenTime");
const pct = (
  key: ImpactKey,
  t: number,
  v: number,
  max: number,
  group?: string,
): Part => ({
  key,
  t,
  w: max * clamp(Math.abs(v) / 100),
  a: Math.abs(v),
  group,
});
const slow = (c: Context, t = c.m("slowTime"), v = c.m("slow")) =>
  pct("dSlow", t, v, 0.45, "movement");
const speed = (c: Context, t: number, v = c.m("attackSlow")) => ({
  ...pct("dSpeed", t, (Math.abs(v) * 100) / 170, 0.4, "attacks"),
  a: Math.abs(v),
});
const blind = (t: number, p: number) => pct("dMiss", t, p, 0.4, "attacks");
const loss = (c: Context, t: number, v = c.m("attackLoss")) =>
  pct("dAttack", t, v, 0.4, "attacks");
const amp = (c: Context, t: number, v = c.m("amplify")) =>
  pct("dAmp", t, v, 0.75);
const resist = (c: Context, t: number, v = c.m("magicLoss")) =>
  pct("dMagic", t, v, 0.5);
const deny = (t: number, v = 100) => pct("dDeny", t, v, 0.35);
const stat = (t: number, v: number) => pct("dAttribute", t, v, 0.5);
function armor(c: Context, t: number, v = c.m("armorLoss")): Part {
  const a = Math.abs(v),
    ratio =
      physicalDamageMultiplier(B.targetArmor - a) / damageFactor("physical");
  // Physical effective health lost, with a 45% physical exposure. A large
  // armor swing cannot remove more control than immobilizing the target.
  return { key: "dArmor", w: 0.45 * clamp(1 - 1 / ratio), a, t };
}
const later = (p: Part, start: number) => ({ ...p, start });
const single: Delivery = { aim: "locked", shape: "single" };
const hit: Delivery = { aim: "attack", shape: "single" };
const trigger: Delivery = { aim: "trigger", shape: "single" };
const melee: Delivery = { aim: "melee", shape: "single" };
const circle = (
  size: Expr = "radius",
  aim: Delivery["aim"] = "point",
  delay?: Expr,
): Delivery => ({ aim, shape: "circle", size, delay });
const nearby = (size: Expr = "radius") => circle(size, "nearby");
const zone = (size: Expr = "radius") => circle(size, "stay");
const line = (size: Expr, speed?: Expr): Delivery => ({
  aim: "line",
  shape: "line",
  size,
  speed,
});
const chain = (size: Expr): Delivery => ({
  aim: "locked",
  shape: "chain",
  size,
});
const same = undefined;
const scaled = (t: number) =>
  Math.min(t, 5) + (3 * Math.max(0, t - 5)) / (3 + Math.max(0, t - 5));

function cc(c: Context, delivery: Delivery | undefined, ...parts: Part[]) {
  c.aim(delivery);
  control(c, parts);
}
function control(c: Context, parts: Part[]) {
  if (c.fields.get("SpellImmunityType")?.value === "SPELL_IMMUNITY_ENEMIES_YES")
    c.factor("immunity", 1.12);
  if (!parts.length) return;
  const rows = parts
    .map((p) => ({
      ...p,
      start: p.start ?? 0,
      end: (p.start ?? 0) + p.t,
      total: 0,
    }))
    .sort((x, y) => y.w - x.w);
  if (
    rows.some(
      (p) =>
        p.t < 0 ||
        p.start < 0 ||
        p.w < 0 ||
        p.w > 1 ||
        !Number.isFinite(p.w + p.start + p.t + (p.a ?? 0)),
    )
  )
    throw unavailable;
  const ends = [...new Set(rows.flatMap((p) => [p.start, p.end]))].sort(
    (a, b) => a - b,
  );
  let overlap = false;
  for (let i = 1; i < ends.length; i++) {
    const start = ends[i - 1],
      end = ends[i];
    const groups = new Set<string>();
    let left = 1;
    for (const r of rows) {
      if (r.start > start || r.end < end || !r.w) continue;
      if (left < 1) overlap = true;
      if (r.group && groups.has(r.group)) continue;
      // Measured from the beginning of this effect, not the cast animation.
      r.total += left * r.w * (scaled(end - r.start) - scaled(start - r.start));
      left *= 1 - r.w;
      if (r.group) groups.add(r.group);
    }
  }
  for (const r of rows)
    c.add(r.key, r.total, ...(r.a === undefined ? [r.t] : [r.a, r.t]));
  if (overlap) c.factor("dOverlap", 1);
  if (rows.some((p) => p.start > 0)) c.factor("dSequence", 1);
  if (rows.some((p) => p.t > 5)) c.factor("dShort", 1);
}
const returnTime = (d: number) => 0.6 * clamp(Math.abs(d) / B.speed, 2.5);
function shift(c: Context, d = c.m("push")) {
  c.add("dShift", returnTime(d), Math.abs(d));
}
function drain(c: Context, n = c.m("manaLoss")) {
  const v = clamp(n, B.targetMana);
  c.add("dDrain", (1.25 * v) / B.targetMana, v);
}
function odds(c: Context, p: number) {
  c.factor("dChance", clamp(p / 100), p);
}
function proc(c: Context) {
  c.use = everyAttack;
}
function spell(c: Context) {
  c.use = everySpell;
}
function conditional(c: Context) {
  c.factor("dConditional", 0.75);
}
function stacks(c: Context, n: number) {
  c.factor("dHit", 0.8, n);
  c.wait = n * B.attackTime;
}

export const disable: Rules = {
  abaddon_death_coil: (c) => cc(c, same, slow(c)),
  abaddon_frostmourne: (c) => {
    cc(c, same, slow(c, c.n("curse_duration")));
    proc(c);
  },
  abaddon_withering_mist: (c) => {
    if (c.field("heal_reduction_pct")) {
      cc(c, trigger, deny(weak(c), c.n("heal_reduction_pct")));
      c.factor("conditionalHp", 0.6);
    } else
      cc(
        c,
        trigger,
        deny(
          weak(c),
          (c.n("max_heal_reduction_pct") + c.n("min_heal_reduction_pct")) / 2,
        ),
      );
    spell(c);
  },
  abyssal_underlord_atrophy_aura: (c) => {
    cc(c, zone(), loss(c, B.window));
    c.use = constant;
  },
  abyssal_underlord_pit_of_malice: (c) => cc(c, zone(), lock(c, "dRoot")),
  alchemist_acid_spray: (c) => cc(c, same, armor(c, secs(c))),
  alchemist_corrosive_weaponry: (c) => {
    const t = c.n("debuff_duration");
    cc(
      c,
      hit,
      slow(c, t),
      loss(
        c,
        t,
        c.has("attackLoss") ? c.m("attackLoss") : c.n("attack_dmg_per_stack"),
      ),
    );
    proc(c);
    if (c.has("attackLoss")) stacks(c, B.hits);
  },
  alchemist_unstable_concoction: (c) => cc(c, same, stun(c)),
  ancient_apparition_bone_chill: (c) => {
    const t = weak(c);
    cc(
      c,
      trigger,
      stat(t, c.n("str_reduction")),
      ...(c.has("slow") ? [slow(c, t)] : []),
    );
    spell(c);
  },
  ancient_apparition_chilling_touch: (c) =>
    cc(c, same, slow(c, c.m("slowTime"), c.n("slow"))),
  ancient_apparition_cold_feet: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, same, later(stun(c), t), ...(c.has("slow") ? [slow(c, t)] : []));
    conditional(c);
  },
  ancient_apparition_ice_blast: (c) => cc(c, same, deny(weak(c))),
  ancient_apparition_ice_vortex: (c) => {
    const t = c.n("vortex_duration");
    cc(c, same, slow(c, t), resist(c, t, c.n("spell_resist_pct")));
  },
  antimage_mana_break: (c) => {
    cc(c, same);
    drain(c);
    proc(c);
  },
  antimage_mana_void: (c) => cc(c, same, stun(c)),
  antimage_persectur: (c) => {
    cc(c, hit, slow(c));
    proc(c);
  },
  arc_warden_flux: (c) => cc(c, same, slow(c, secs(c))),
  arc_warden_spark_wraith: (c) => cc(c, same, slow(c)),
  axe_battle_hunger: (c) => cc(c, same, slow(c, secs(c))),
  axe_berserkers_call: (c) => cc(c, nearby(), lock(c, "dTaunt")),
  bane_enfeeble: (c) =>
    cc(
      c,
      same,
      loss(c, secs(c)),
      pct("dSpell", secs(c), c.n("cast_reduction"), 0.2),
    ),
  bane_fiends_grip: (c) => {
    cc(c, same, lock(c, "dHold"));
    drain(
      c,
      (Math.floor(c.m("lock") / c.n("fiend_grip_tick_interval")) *
        B.targetMaxMana *
        c.n("fiend_grip_mana_drain")) /
        100,
    );
  },
  bane_ichor_of_nyctasha: (c) => {
    const t = c.m("lock");
    c.add("dStatus", t, t);
    c.wait = B.deathPeriod;
    c.factor("kill", 0.7);
  },
  bane_nightmare: (c) => {
    cc(c, single, lock(c, "dSleep"));
    c.factor("dRelease", 0.7);
  },
  batrider_flamebreak: (c) => {
    cc(
      c,
      same,
      stop("dStun", c.n("stun_duration")),
      slow(c, c.n("damage_duration")),
    );
    shift(c, c.n("knockback_distance"));
  },
  batrider_flaming_lasso: (c) => {
    cc(c, melee, lock(c, "dHold"));
    shift(c, Math.min(B.travel, B.speed * c.m("lock")));
    c.factor("maintain", 0.9);
  },
  batrider_sticky_napalm: (c) => {
    cc(
      c,
      circle(),
      slow(c, secs(c)),
      pct("dTurn", secs(c), c.n("turn_rate_pct"), 0.15),
    );
    c.factor("prerequisite", 0.9);
  },
  beastmaster_primal_roar: (c) => {
    cc(c, single, stun(c));
    // The corridor pushes and slows secondary targets. Only the selected
    // target is stunned, so the path must not multiply the main stun.
    const width = c.n("damage_radius"),
      push = c.n("push_distance");
    if (width <= 0) throw unavailable;
    const share = coverageFactor("line", width, 1, 0.45) - 1;
    const t = c.n("slow_duration");
    const moveSlow = Math.abs(c.n("slow_movement_speed_pct"));
    const attackSlow = Math.abs(c.n("slow_attack_speed_pct"));
    const move = slow(c, t, moveSlow).w,
      attack = speed(c, t, attackSlow).w;
    c.add("dSidePush", share * returnTime(push), push, width);
    c.add(
      "dSideSlow",
      share * scaled(t) * (move + (1 - move) * attack),
      moveSlow,
      attackSlow,
      t,
    );
  },
  beastmaster_summon_raptor: (c) => cc(c, same, root(c)),
  beastmaster_summon_razorback: (c) => {
    const t = c.n("boar_poison_duration_tooltip");
    cc(c, hit, slow(c, t), speed(c, t, c.m("slow")));
    c.factor("unitAcquire", 0.85);
  },
  beastmaster_summon_thunderhide: (c) => {
    const t = c.m("slowTime");
    cc(
      c,
      zone(unit("big_thunder_lizard_slam", "radius")),
      slow(c, t, c.n(unit("big_thunder_lizard_slam", "movespeed_slow"))),
      speed(c, t, c.n(unit("big_thunder_lizard_slam", "attack_slow_tooltip"))),
    );
  },
  beastmaster_wild_axes: (c) => {
    cc(c, same, amp(c, weak(c), c.m("amplify") * 2));
    c.factor("specificSpell", 0.7);
  },
  bex_cosmic_horrors: (c) =>
    cc(c, circle("impact_radius", "point", "projectile_travel_time"), root(c)),
  bex_eldritch_grasp: (c) => {
    cc(c, same, slow(c));
    shift(
      c,
      Math.max(0, c.n("tentacle_range") - c.n("tentacle_pull_to_range")),
    );
    conditional(c);
  },
  bex_engorge: (c) => {
    cc(c, same, lock(c, "dBanish"));
    shift(c);
  },
  bex_madness: (c) => {
    cc(c, same, lock(c, "dForce"));
    c.factor("ramp", 0.6);
    spell(c);
  },
  bex_tendril: (c) => {
    const n = Math.floor(B.window / c.n("attack_rate_tooltip"));
    cc(c, same, slow(c, n * c.m("slowTime")));
    c.factor("dTick", 1, n);
  },
  bloodseeker_blood_bath: (c) => cc(c, same, silence(c)),
  bounty_hunter_shuriken_toss: (c) => cc(c, same, slow(c)),
  bounty_hunter_track: (c) => cc(c, single, amp(c, secs(c))),
  bounty_hunter_wind_walk: (c) => {
    cc(c, hit, stun(c));
    conditional(c);
  },
  brewmaster_cinder_brew: (c) => cc(c, same, slow(c, secs(c))),
  brewmaster_primal_split: (c) => {
    cc(c, melee);
    shift(c);
    c.factor("dBase", 0.8);
  },
  brewmaster_thunder_clap: (c) =>
    cc(c, same, slow(c, secs(c)), speed(c, secs(c))),
  bristleback_hairball: (c) => {
    const goo = (k: string) => c.n(other("bristleback_viscous_nasal_goo", k)),
      t = goo("goo_duration");
    cc(
      c,
      circle(),
      armor(c, t),
      slow(
        c,
        t,
        goo("base_move_slow") + goo("move_slow_per_stack") * c.n("goo_stacks"),
      ),
    );
  },
  bristleback_viscous_nasal_goo: (c) => {
    const t = c.n("goo_duration");
    cc(
      c,
      single,
      armor(c, t, c.has("armorLoss") ? c.m("armorLoss") : c.n("base_armor")),
      slow(c, t),
    );
  },
  broodmother_incapacitating_bite: (c) => {
    cc(
      c,
      hit,
      slow(c, secs(c)),
      blind(secs(c), c.n("miss_chance")),
      amp(c, secs(c), (100 * c.n("attack_damage")) / B.attack),
    );
    proc(c);
  },
  broodmother_spawn_spiderlings: (c) => cc(c, same, slow(c)),
  broodmother_sticky_snare: (c) =>
    cc(
      c,
      { aim: "trap", shape: "line", size: "width", delay: "formation_delay" },
      root(c),
    ),
  centaur_hoof_stomp: (c) => cc(c, same, stun(c)),
  centaur_stampede: (c) =>
    cc(c, same, slow(c, c.m("slowTime"), c.n("slow_movement_speed"))),
  chaos_knight_chaos_bolt: (c) => {
    const a = c.n("stun_min"),
      b = c.m("stun");
    cc(c, same, stop("dStun", (a + b) / 2));
    c.factor("dMean", 1, a, b);
  },
  chaos_knight_reality_rift: (c) => {
    cc(c, single, armor(c, secs(c)));
    shift(c, c.n("pull_distance"));
  },
  chen_penitence: (c) => cc(c, same, slow(c, secs(c))),
  crystal_maiden_crystal_clone: (c) =>
    cc(c, circle("frostbite_radius", "trap"), root(c)),
  crystal_maiden_crystal_nova: (c) =>
    cc(c, same, slow(c), speed(c, c.m("slowTime"))),
  crystal_maiden_freezing_field: (c) => {
    const t = Math.min(B.window, c.n("AbilityChannelTime"));
    cc(c, same, slow(c, t), speed(c, t));
    c.factor("dWindow", 1, t);
  },
  crystal_maiden_frostbite: (c) =>
    cc(c, same, root(c), stop("dDisarm", c.m("root"))),
  dark_seer_normal_punch: (c) => {
    cc(c, same, stun(c));
    shift(c);
  },
  dark_seer_vacuum: (c) => {
    cc(c, same, lock(c, "dStun"));
    shift(c, c.n("radius") * 0.5);
  },
  dark_seer_wall_of_replica: (c) => cc(c, same, slow(c)),
  dark_willow_bramble_maze: (c) => cc(c, same, root(c)),
  dark_willow_cursed_crown: (c) => {
    cc(c, circle("stun_radius", "locked"), stun(c));
    const s = c.n("delay");
    c.factor("windup", 1 / (1 + s / 10), s);
  },
  dark_willow_terrorize: (c) =>
    cc(
      c,
      {
        aim: "point",
        shape: "circle",
        size: "destination_radius",
        speed: "destination_travel_speed",
      },
      lock(c, "dFear"),
    ),
  dawnbreaker_celestial_hammer: (c) =>
    cc(c, same, slow(c, c.n("flare_debuff_duration"))),
  dawnbreaker_fire_wreath: (c) => cc(c, same, stun(c)),
  dawnbreaker_solar_guardian: (c) =>
    cc(
      c,
      circle("radius", "point", add("AbilityChannelTime", "airtime_duration")),
      stun(c),
    ),
  dazzle_innate_weave: (c) => {
    cc(c, trigger, armor(c, weak(c), c.m("armorLoss") * B.hits));
    spell(c);
    c.factor("skillGroup", 0.8, B.hits);
  },
  dazzle_poison_touch: (c) => cc(c, same, slow(c, secs(c))),
  death_prophet_silence: (c) =>
    cc(
      c,
      {
        aim: "point",
        shape: "circle",
        size: "radius",
        speed: "projectile_speed",
      },
      silence(c),
    ),
  disruptor_electromagnetic_repulsion: (c) => {
    cc(c, same, lock(c, "dStun"));
    shift(c, c.n("effect_radius") / 2);
    c.factor("onDamage", 0.8);
  },
  disruptor_glimpse: (c) => {
    cc(c, single);
    shift(c);
    c.factor("prerequisite", 0.85);
  },
  disruptor_kinetic_fence: (c) =>
    cc(
      c,
      {
        aim: "point",
        shape: "line",
        size: "wall_width",
        delay: "formation_time",
      },
      stop("dBlock", c.m("blockTime")),
    ),
  disruptor_kinetic_field: (c) =>
    cc(
      c,
      circle("radius", "point", "formation_time"),
      stop("dBlock", c.m("blockTime")),
    ),
  disruptor_static_storm: (c) => cc(c, same, silence(c)),
  disruptor_thunder_strike: (c) => {
    const n = Math.min(
        c.n("strikes"),
        1 + Math.floor(B.window / c.n("strike_interval")),
      ),
      s = c.m("slowTime") * n,
      v = c.n("slow_amount");
    cc(c, same, slow(c, s, v), speed(c, s, v));
    c.factor("dTick", 1, n);
  },
  doom_bringer_doom: (c) =>
    cc(c, same, silence(c), deny(secs(c)), stop("dPurge", B.control)),
  doom_bringer_infernal_blade: (c) => cc(c, same, stun(c)),
  dragon_knight_breathe_fire: (c) => cc(c, same, loss(c, secs(c))),
  dragon_knight_dragon_tail: (c) => cc(c, same, stun(c)),
  dragon_knight_elder_dragon_form: (c) => {
    const t = c.n(rank("frost_duration"));
    cc(
      c,
      circle(rank("ranged_splash_radius"), "attack"),
      slow(c, t),
      speed(c, t, c.n(rank("frost_bonus_attack_speed"))),
    );
  },
  drow_ranger_frost_arrows: (c) => cc(c, same, slow(c, c.n("AbilityDuration"))),
  drow_ranger_glacier: (c) => {
    cc(c, nearby("ramp_radius"));
    shift(c);
  },
  drow_ranger_multishot: (c) =>
    cc(
      c,
      same,
      slow(c, c.n(other("drow_ranger_frost_arrows", "AbilityDuration"))),
    ),
  drow_ranger_wave_of_silence: (c) => {
    cc(c, line("wave_width", "wave_speed"), silence(c));
    shift(
      c,
      c.n("knockback_distance_max") * clamp(1 - B.travel / c.n("wave_length")),
    );
  },
  earth_spirit_boulder_smash: (c) => {
    cc(c, melee, slow(c));
    shift(c, c.n("unit_distance"));
  },
  earth_spirit_geomagnetic_grip: (c) => cc(c, same, silence(c)),
  earth_spirit_petrify: (c) => cc(c, single, lock(c, "dBanish")),
  earth_spirit_rolling_boulder: (c) => cc(c, same, stun(c)),
  earthshaker_aftershock: (c) => cc(c, same, stun(c)),
  earthshaker_fissure: (c) =>
    cc(c, same, stun(c), stop("dBlock", c.m("blockTime"))),
  elder_titan_earth_splitter: (c) => {
    cc(c, same, slow(c));
    shift(c, c.n("crack_width") / 2);
  },
  elder_titan_echo_stomp: (c) => {
    cc(c, same, lock(c, "dSleep"));
    c.factor("dRelease", 0.75);
  },
  elder_titan_natural_order: (c) => {
    cc(
      c,
      zone(),
      armor(c, B.window, (B.targetArmor * c.n("armor_reduction_pct")) / 100),
      resist(c, B.window, (B.targetMagicResistance * c.m("magicLoss")) / 100),
    );
    c.factor("prerequisite", 0.8);
    c.use = constant;
  },
  ember_spirit_searing_chains: (c) => cc(c, same, root(c)),
  enchantress_enchant: (c) =>
    cc(
      c,
      single,
      slow(c, c.m("slowTime"), c.n("slow_movement_speed")),
      stop("dPurge", B.control),
    ),
  enchantress_little_friends: (c) => {
    cc(c, single, root(c));
    c.factor("unitShared", 0.8);
  },
  enchantress_untouchable: (c) => {
    cc(c, trigger, speed(c, c.m("slowTime")));
    c.factor("onDamage", 0.85);
  },
  enigma_black_hole: (c) => {
    cc(c, same, lock(c, "dHold"));
    shift(c, c.n("pull_speed") * c.m("lock"));
  },
  enigma_event_horizon: (c) => {
    cc(c, zone(), slow(c, B.window));
    c.factor("direction", 0.8);
    c.use = constant;
  },
  enigma_malefice: (c) => {
    const n = c.n("stun_instances");
    cc(c, same, stop("dStun", c.m("stun") * n));
    c.factor("dTick", 1, n);
  },
  faceless_void_chronosphere: (c) => {
    cc(c, circle(), lock(c, "dHold"));
    c.factor("dBeneficial", 0.9);
  },
  faceless_void_time_dilation: (c) => {
    const n = B.cooling + 1,
      t = secs(c);
    cc(
      c,
      same,
      slow(c, t, n * c.m("slow")),
      speed(c, t, n * c.m("attackSlow")),
      pct("dCooldown", t, c.n("cooldown_percentage"), 0.35),
    );
    c.factor("useCharges", 1, n);
  },
  faceless_void_time_lock: (c) => {
    cc(c, same, stun(c));
    odds(c, c.n("chance_pct"));
    proc(c);
  },
  furion_curse_of_the_forest: (c) => {
    if (c.field("damage_per_tree")) cc(c, circle(), slow(c, secs(c)));
    else {
      cc(c, same, slow(c, secs(c)));
      proc(c);
    }
  },
  furion_sprout: (c) => cc(c, same, stop("dBlock", c.m("blockTime"))),
  grimstroke_dark_artistry: (c) => cc(c, same, slow(c)),
  grimstroke_ink_creature: (c) => {
    cc(c, same, stop("dSilence", c.n("latch_duration")));
    c.factor("dFragile", 0.75);
  },
  grimstroke_ink_trail: (c) => {
    cc(c, trigger, pct("dDamage", weak(c), c.n("damage_reduction"), 0.8));
    c.factor("self", 0.75);
    spell(c);
  },
  grimstroke_soul_chain: (c) => {
    cc(c, single, lock(c, "dLeash"));
    c.factor("party", 1.35, 2);
    c.factor("unitShared", 0.8);
  },
  grimstroke_spirit_walk: (c) => {
    cc(c, same, stun(c));
    c.factor("maintain", 0.8);
  },
  gyrocopter_call_down: (c) =>
    cc(c, same, slow(c, c.m("slowTime"), c.n("slow"))),
  gyrocopter_homing_missile: (c) => {
    cc(c, same, stun(c));
    c.factor("dFragile", 0.7);
  },
  hoodwink_acorn_shot: (c) => cc(c, same, slow(c)),
  hoodwink_bushwhack: (c) => {
    cc(c, same, stun(c));
    shift(c, c.n("trap_radius") / 2);
    c.factor("location", 0.75);
  },
  hoodwink_hunters_boomerang: (c) => {
    const t = c.n("mark_duration");
    cc(c, same, slow(c, t), resist(c, t, c.n("spell_amp")));
  },
  hoodwink_sharpshooter: (c) => {
    const t = c.n("max_slow_debuff_duration");
    cc(c, same, stop("dBreak", t), slow(c, t));
  },
  huskar_inner_fire: (c) => {
    cc(c, same, silence(c));
    shift(c, c.n("knockback_distance") / 2);
  },
  huskar_life_break: (c) => cc(c, same, slow(c), speed(c, c.m("slowTime"))),
  invoker_cold_snap: (c) => {
    const n = Math.min(
      1 + B.hits,
      Math.ceil(c.n(orb("duration")) / c.n(orb("freeze_cooldown"))),
    );
    cc(c, same, stop("dStun", n * c.m("stun")));
    c.factor("dTick", 0.9, n);
  },
  invoker_deafening_blast: (c) =>
    cc(
      c,
      same,
      lock(c, "dDisarm"),
      stop("dKnock", c.n(orb("knockback_duration"))),
    ),
  invoker_emp: (c) => {
    cc(c, same);
    drain(c);
  },
  invoker_forge_spirit: (c) => {
    cc(c, hit, armor(c, B.window));
    stacks(c, B.hits);
  },
  invoker_ghost_walk: (c) => cc(c, zone("area_of_effect"), slow(c, B.window)),
  invoker_ice_wall: (c) =>
    cc(c, same, slow(c, c.m("slowTime"), c.n(orb("slow")))),
  invoker_tornado: (c) =>
    cc(c, same, lock(c, "dBanish"), stop("dPurge", B.control)),
  jakiro_dual_breath: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, same, slow(c, t), speed(c, t));
  },
  jakiro_ice_path: (c) => cc(c, same, stun(c)),
  jakiro_liquid_fire: (c) => cc(c, same, speed(c, c.n("AbilityDuration"))),
  jakiro_liquid_ice: (c) => cc(c, same, slow(c, secs(c))),
  keeper_of_the_light_blinding_light: (c) => {
    cc(c, circle(), blind(secs(c), c.n("miss_rate")));
    shift(c, c.n("knockback_distance"));
  },
  keeper_of_the_light_radiant_bind: (c) => {
    const t = c.m("slowTime");
    cc(
      c,
      single,
      slow(c, t, c.has("slow") ? c.m("slow") : c.n("slow")),
      ...(c.has("magicLoss") ? [resist(c, t)] : []),
    );
    c.factor("ramp", 0.8);
  },
  keeper_of_the_light_will_o_wisp: (c) => {
    cc(c, same, lock(c, "dForce"));
    c.factor("ward", 0.75);
  },
  kez_echo_slash: (c) => {
    const n = c.n("katana_strikes");
    cc(c, same, slow(c, c.n("tag_slow_duration") * n));
    c.factor("dTick", 1, n);
  },
  kez_grappling_claw: (c) => cc(c, same, slow(c)),
  kez_shodo_sai: (c) => {
    cc(c, trigger, stun(c));
    c.use = {};
    c.factor("position", 0.8);
  },
  kez_talon_toss: (c) => cc(c, same, silence(c)),
  kunkka_ghostship: (c) => cc(c, same, stun(c)),
  kunkka_tidal_wave: (c) => {
    cc(c, same, stop("dDisarm", secs(c)));
    shift(c);
  },
  kunkka_torrent: (c) => cc(c, same, stun(c), later(slow(c), c.m("stun"))),
  kunkka_x_marks_the_spot: (c) => {
    cc(c, single);
    shift(c);
    c.factor("prerequisite", 0.85);
  },
  largo_catchy_lick: (c) => {
    cc(c, same, stop("dPurge", B.control));
    shift(c);
  },
  largo_frogstomp: (c) => {
    const t = c.n("total_ticks") * c.n("stomp_interval"),
      n = Math.min(c.n("total_ticks"), B.window / c.n("stomp_interval"));
    cc(c, same, slow(c, t), stop("dStun", n * c.m("stun")));
    c.factor("dTick", 1, n);
  },
  legion_commander_duel: (c) => {
    cc(
      c,
      melee,
      stop("dForce", c.m("silence")),
      silence(c),
      stop("dMute", c.m("silence")),
    );
    c.factor("dBeneficial", 0.75);
  },
  legion_commander_overwhelming_odds: (c) => cc(c, same, slow(c)),
  leshrac_greater_lightning_storm: (c) => {
    const t = c.m("lock");
    if (c.tag("purge"))
      cc(c, zone(), lock(c, "dDisarm"), stop("dPurge", B.control));
    else
      cc(
        c,
        zone(),
        lock(c, "dDisarm"),
        slow(c, t),
        resist(c, t, c.n("magic_amp")),
      );
  },
  leshrac_lightning_storm: (c) => cc(c, same, slow(c)),
  leshrac_split_earth: (c) => cc(c, same, stun(c)),
  lich_chain_frost: (c) => cc(c, same, slow(c), speed(c, c.m("slowTime"))),
  lich_frost_nova: (c) => {
    // Frost Blast loses damage off-center, while the slow covers the whole area.
    const t = c.n("AbilityDuration");
    cc(c, circle("radius", "locked"), slow(c, t), speed(c, t));
  },
  lich_frost_shield: (c) => {
    const n = 1 + Math.floor((B.window - c.m("slowTime")) / c.n("interval"));
    cc(c, same, slow(c, n * c.m("slowTime")));
    c.factor("dTick", 1, n);
  },
  lich_ice_spire: (c) =>
    cc(
      c,
      zone("aura_radius"),
      slow(c, Math.min(B.window, secs(c)) + c.m("slowTime")),
    ),
  lich_sinister_gaze: (c) => {
    cc(c, single, lock(c, "dForce"));
    drain(c, (B.targetMana * c.n("mana_drain")) / 100);
  },
  life_stealer_open_wounds: (c) =>
    cc(c, single, slow(c, secs(c), c.m("slow") * 0.5)),
  lina_light_strike_array: (c) => cc(c, same, stun(c)),
  lion_impale: (c) => cc(c, same, stun(c)),
  lion_mana_drain: (c) => {
    cc(c, single, slow(c, secs(c)));
    drain(c, c.n("mana_per_second") * secs(c));
  },
  lion_voodoo: (c) => cc(c, single, lock(c, "dHex")),
  lone_druid_entangle: (c) => {
    cc(c, hit, root(c));
    c.use = {};
    stacks(c, c.n("hits_required"));
  },
  lone_druid_savage_roar: (c) => cc(c, nearby(), lock(c, "dFear")),
  lone_druid_spirit_bear_fetch: (c) => {
    cc(c, melee, root(c));
    shift(c, Math.min(B.travel, c.m("root") * B.speed));
    c.factor("maintain", 0.85);
  },
  luna_lucent_beam: (c) => cc(c, same, stun(c)),
  lycan_howl: (c) => {
    const t = c.n("howl_duration");
    control(c, [armor(c, t), loss(c, t)]);
    // Average the two complete events. A night cast has no proximity check.
    const day = resolveDelivery(c.owner, nearby(), c.data.read);
    const night = resolveDelivery(
      c.owner,
      { aim: "locked", shape: "global" },
      c.data.read,
    );
    if (!day?.size || !night) throw unavailable;
    const a = deliveryFactors(day),
      b = deliveryFactors(night);
    c.factor(
      "dHowl",
      (a.coverage * a.ease + b.coverage * b.ease) / 2,
      day.size,
    );
  },
  lycan_summon_wolves: (c) => {
    const t = c.n(unit("lycan_summon_wolves_critical_strike", "maim_duration"));
    cc(c, hit, speed(c, t));
    odds(c, c.n(unit("lycan_summon_wolves_critical_strike", "maim_chance")));
  },
  magnataur_horn_toss: (c) => {
    const s = c.m("lock") + c.m("stun");
    cc(
      c,
      same,
      stop("dStun", s),
      later(slow(c, c.m("slowTime"), c.n("horn_toss_slow_pct")), s),
    );
    shift(c, c.n("destination_offset"));
  },
  magnataur_reverse_polarity: (c) => {
    cc(c, same, stun(c));
    shift(c, c.n("pull_radius") / 2);
  },
  magnataur_shockwave: (c) => {
    cc(c, same, slow(c, c.n("basic_slow_duration")));
    shift(c, c.n("pull_distance"));
  },
  magnataur_skewer: (c) => {
    cc(c, same, slow(c));
    shift(c, Math.min(B.travel, c.n("range")));
  },
  marci_companion_run: (c) => {
    cc(c, same, stun(c));
    c.factor("unitTarget", 0.85);
  },
  marci_grapple: (c) => {
    cc(c, same, slow(c));
    shift(c, c.n("throw_distance_behind"));
  },
  marci_unleash: (c) => {
    const t = c.n("pulse_debuff_duration");
    // Only the flurry target is slowed. Nearby enemies take the pulse damage.
    cc(c, hit, slow(c, t), speed(c, t, c.n("pulse_attack_slow_pct")));
    c.factor("ramp", 0.85);
  },
  mars_arena_of_blood: (c) => {
    cc(
      c,
      circle("radius", "point", "formation_time"),
      stop("dBlock", c.m("blockTime")),
    );
    shift(c, c.n("spear_distance_from_wall"));
  },
  mars_gods_rebuke: (c) => {
    cc(c, same, slow(c));
    shift(c, c.n("knockback_distance"));
  },
  mars_spear: (c) => {
    cc(c, same, stun(c));
    shift(c, B.travel);
    c.factor("location", 0.7);
  },
  medusa_cold_blooded: (c) => cc(c, same, lock(c, "dStun")),
  medusa_gorgon_grasp: (c) => cc(c, same, root(c)),
  medusa_stone_gaze: (c) => {
    const t = c.n("face_duration");
    cc(c, nearby(), slow(c, t), speed(c, t, c.m("slow")), later(stun(c), t));
    c.factor("dStoneAmp", 1, c.n("bonus_physical_damage"));
    c.factor("position", 0.7);
  },
  meepo_earthbind: (c) =>
    cc(
      c,
      { aim: "point", shape: "circle", size: "radius", speed: "speed" },
      root(c),
    ),
  meepo_fling_release: (c) => cc(c, same, slow(c)),
  meepo_geomancy: (c) => {
    cc(c, hit, slow(c));
    c.factor("location", 0.65);
    proc(c);
  },
  mirana_arrow: (c) => cc(c, same, stun(c)),
  monkey_king_boundless_strike: (c) => cc(c, same, stun(c)),
  monkey_king_primal_spring: (c) =>
    cc(c, same, slow(c, c.n("impact_slow_duration"))),
  morphling_adaptive_strike_agi: (c) => {
    const min = c.n("stun_min"),
      max = c.m("stun");
    cc(c, same, stop("dStun", (min + max) / 2));
    shift(c, (c.n("knockback_min") + c.n("knockback_max")) / 2);
    c.factor("dMean", 1, min, max);
  },
  muerta_dead_shot: (c) => {
    // The ricochet stops on the first hero. Score the original slow separately.
    cc(
      c,
      {
        aim: "intercept",
        shape: "single",
        size: "ricochet_radius_end",
        speed: "speed",
      },
      lock(c, "dFear"),
    );
    c.add(
      "dExtra",
      c.m("slowTime") * 0.45 * clamp(c.m("slow") / 100) * 0.45,
      c.m("slowTime"),
    );
    c.factor("dOther", 1);
  },
  muerta_spectral_slug: (c) => {
    const t = secs(c);
    cc(
      c,
      same,
      stop("dDisarm", t),
      slow(c, t),
      pct("dMagicAmp", t, c.n("bonus_spell_damage_pct"), 0.5),
    );
    shift(c, c.n("knockback_distance"));
  },
  muerta_the_calling: (c) => cc(c, same, silence(c), slow(c, secs(c))),
  naga_siren_ensnare: (c) => cc(c, single, root(c)),
  naga_siren_reel_in: (c) => {
    cc(c, zone());
    shift(c);
    conditional(c);
  },
  naga_siren_rip_tide: (c) => {
    const n = c.n("hits");
    cc(c, same, armor(c, secs(c)));
    stacks(c, n);
  },
  naga_siren_song_of_the_siren: (c) => {
    cc(c, nearby(), lock(c, "dBanish"));
    c.factor("dBeneficial", 0.8);
  },
  necrolyte_ghost_shroud: (c) => cc(c, zone("slow_aoe"), slow(c, secs(c))),
  necrolyte_reapers_scythe: (c) => cc(c, same, stun(c)),
  nevermore_dark_lord: (c) => {
    cc(
      c,
      zone("presence_radius"),
      armor(c, B.window),
      ...(c.has("magicLoss") ? [resist(c, B.window)] : []),
    );
    c.use = constant;
  },
  nevermore_requiem: (c) => {
    const s = c.m("lock");
    cc(
      c,
      same,
      lock(c, "dFear"),
      slow(c, c.has("slowTime") ? c.m("slowTime") : s),
      ...(c.has("magicLoss") ? [resist(c, s)] : []),
    );
  },
  night_stalker_crippling_fear: (c) => {
    cc(
      c,
      same,
      stop("dSilence", (c.n("duration_day") + c.n("duration_night")) / 2),
    );
    c.factor("dSolar", 1);
  },
  night_stalker_void: (c) => {
    const t = (c.n("duration_day") + c.n("duration_night")) / 2;
    cc(c, same, slow(c, t), speed(c, t), stop("dStun", B.miniStun / 2));
    c.factor("dSolar", 1);
  },
  nyx_assassin_impale: (c) => cc(c, same, stun(c)),
  nyx_assassin_jolt: (c) => {
    cc(c, same);
    drain(c);
  },
  nyx_assassin_spiked_carapace: (c) => {
    cc(c, same, stun(c));
    c.factor("reactive", 0.8);
  },
  obsidian_destroyer_astral_imprisonment: (c) => {
    cc(c, same, lock(c, "dBanish"));
    drain(c, (B.targetMaxMana * c.n("mana_capacity_steal")) / 100);
  },
  ogre_magi_fireblast: (c) => cc(c, same, stun(c)),
  ogre_magi_ignite: (c) => cc(c, same, slow(c, secs(c))),
  ogre_magi_unrefined_fireblast: (c) => cc(c, same, stun(c)),
  omniknight_degen_aura: (c) => {
    cc(c, zone(), slow(c, B.window));
    c.use = constant;
  },
  omniknight_hammer_of_purity: (c) => cc(c, same, slow(c)),
  oracle_fates_edict: (c) => {
    cc(c, single, lock(c, "dDisarm"));
    c.factor("dBeneficial", 0.75);
  },
  oracle_fortunes_end: (c) => cc(c, same, root(c), stop("dPurge", B.control)),
  oracle_rain_of_destiny: (c) => cc(c, same, deny(weak(c), c.n("heal_amp"))),
  pangolier_gyroshell: (c) => {
    cc(c, same, stun(c));
    shift(c, c.n("knockback_radius"));
  },
  pangolier_lucky_shot: (c) => {
    cc(c, hit, speed(c, secs(c)), armor(c, secs(c)));
    odds(c, c.n("chance_pct"));
    proc(c);
  },
  pangolier_rollup: (c) => {
    cc(c, same, stun(c));
    c.factor("onDamage", 0.85);
  },
  pangolier_swashbuckle: (c) => cc(c, same, slow(c)),
  phantom_assassin_fan_of_knives: (c) => cc(c, same, stop("dBreak", weak(c))),
  phantom_assassin_stifling_dagger: (c) => cc(c, same, slow(c)),
  phantom_lancer_spirit_lance: (c) => cc(c, same, slow(c)),
  phoenix_fire_spirits: (c) => cc(c, same, speed(c, secs(c))),
  phoenix_icarus_dive: (c) => cc(c, same, slow(c, c.n("burn_duration"))),
  phoenix_supernova: (c) => {
    cc(c, same, stun(c));
    c.factor("ward", 0.75);
  },
  primal_beast_onslaught: (c) => {
    cc(c, same, stun(c));
    shift(c, c.n("knockback_distance"));
  },
  primal_beast_pulverize: (c) => {
    cc(
      c,
      { aim: "melee", shape: "single", hold: "channel_time" },
      stop("dHold", c.n("channel_time")),
    );
    const n = Math.floor(c.n("channel_time") / c.n("interval"));
    c.add("dExtra", n * c.m("stun") * 0.45, n * c.m("stun"));
  },
  primal_beast_rock_throw: (c) => cc(c, same, stun(c)),
  primal_beast_uproar: (c) => {
    cc(
      c,
      nearby(),
      slow(
        c,
        c.m("slowTime"),
        c.has("slow") ? c.m("slow") : c.n("move_slow_per_stack"),
      ),
    );
    c.factor("onDamage", 0.8);
    c.wait = B.window;
  },
  puck_dream_coil: (c) => {
    cc(c, same, stun(c), stop("dLeash", c.n("coil_duration")));
    c.add("dSnap", 0.35 * c.n("coil_stun_duration"), c.n("coil_stun_duration"));
  },
  puck_waning_rift: (c) => cc(c, same, silence(c)),
  pudge_dismember: (c) => {
    cc(c, same, lock(c, "dHold"));
    shift(
      c,
      Math.min(
        c.m("lock") * c.n("pull_units_per_second"),
        B.travel - c.n("pull_distance_limit"),
      ),
    );
  },
  pudge_meat_hook: (c) => {
    cc(c, same);
    shift(c, Math.min(B.travel, c.m("push")));
    c.factor("dDistance", 1, B.travel);
  },
  pudge_rot: (c) => cc(c, same, slow(c, B.window)),
  pugna_decrepify: (c) => {
    const t = c.n("AbilityDuration");
    cc(
      c,
      single,
      stop("dDisarm", t),
      resist(c, t, c.n("bonus_spell_damage_pct")),
      ...(c.tag("slow") ? [slow(c, t)] : []),
    );
    c.factor("dBeneficial", 0.8);
  },
  queenofpain_shadow_strike: (c) =>
    cc(c, same, slow(c, secs(c), c.m("slow") * 0.5)),
  queenofpain_sonic_wave: (c) => {
    cc(c, same);
    shift(c);
  },
  rattletrap_battery_assault: (c) => {
    cc(c, same, stun(c));
    c.factor("dSplit", 0.8);
  },
  rattletrap_hookshot: (c) => cc(c, same, stun(c)),
  rattletrap_power_cogs: (c) => {
    cc(c, nearby("cogs_radius"), stop("dBlock", c.m("blockTime")));
    drain(c, c.n("mana_burn"));
    shift(c, c.n("trigger_distance"));
  },
  rattletrap_rocket_flare: (c) => cc(c, same, slow(c)),
  razor_eye_of_the_storm: (c) => {
    const n = Math.floor(B.window / c.n("strike_interval"));
    cc(c, same, armor(c, secs(c), (c.m("armorLoss") * (1 + n)) / 2));
    c.factor("dTick", 0.85, n);
  },
  razor_plasma_field: (c) =>
    cc(
      c,
      same,
      slow(c, c.m("slowTime"), c.has("slow") ? c.m("slow") : c.n("slow_min")),
    ),
  razor_static_link: (c) => {
    const n = Math.min(B.window, c.n("drain_length"));
    cc(c, single, loss(c, weak(c), (100 * n * c.n("drain_rate")) / B.attack));
    c.factor("maintain", 0.8);
  },
  razor_storm_surge: (c) => cc(c, same, slow(c)),
  riki_blink_strike: (c) =>
    cc(c, same, slow(c, c.m("slowTime"), c.n("slow_pct_tooltip"))),
  riki_smoke_screen: (c) =>
    cc(c, zone(), silence(c), blind(c.m("silence"), c.n("miss_rate"))),
  ringmaster_impalement: (c) => cc(c, same, slow(c)),
  ringmaster_spotlight: (c) =>
    cc(c, zone(), blind(weak(c), c.n("miss_chance"))),
  ringmaster_tame_the_beasts: (c) => cc(c, same, lock(c, "dFear")),
  ringmaster_wheel: (c) => {
    cc(
      c,
      same,
      slow(c, c.n("trap_duration")),
      stop("dForce", c.n("wheel_stun"), c.n("face_duration")),
    );
    shift(c, c.n("knockback_distance"));
    c.factor("position", 0.75);
  },
  ringmaster_whoopee_cushion: (c) =>
    cc(
      c,
      zone("fart_cloud_radius"),
      slow(
        c,
        c.n("fart_cloud_duration") + c.n("fart_cloud_aura_linger_duration"),
      ),
    ),
  rubick_fade_bolt: (c) =>
    cc(
      c,
      chain("radius"),
      pct("dDamage", weak(c), c.n("damage_reduction"), 0.8),
    ),
  rubick_telekinesis: (c) => {
    cc(c, single, lock(c, "dStun"));
    shift(c, c.n("max_land_distance"));
    const s = c.m("stun");
    c.add("dExtra", 0.45 * s, s);
    c.factor("dOther", 1);
  },
  sandking_burrowstrike: (c) => cc(c, same, stun(c)),
  sandking_epicenter: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, same, slow(c, t), speed(c, t));
  },
  sandking_scorpion_strike: (c) => cc(c, circle(), slow(c)),
  shadow_demon_demonic_purge: (c) =>
    cc(
      c,
      same,
      slow(c, c.m("slowTime"), (c.m("slow") + c.n("min_slow")) / 2),
      stop("dPurge", B.control),
    ),
  shadow_demon_disruption: (c) => cc(c, single, lock(c, "dBanish")),
  shadow_demon_menace: (c) => {
    cc(c, hit, amp(c, secs(c), c.m("amplify") * B.hits));
    proc(c);
    stacks(c, B.hits);
  },
  shadow_shaman_shackles: (c) => cc(c, same, lock(c, "dHold")),
  shadow_shaman_voodoo: (c) => cc(c, single, lock(c, "dHex")),
  shredder_chakram: (c) => {
    const n = Math.floor(
      (100 * B.targetMissingHp) / B.targetMaxHp / c.n("slow_health_percentage"),
    );
    cc(c, same, slow(c, B.window, n * c.m("slow")));
    c.factor("useCharges", 1, n);
  },
  shredder_flamethrower: (c) =>
    cc(c, same, slow(c, c.n("debuff_linger_duration"))),
  shredder_whirling_death: (c) =>
    cc(c, same, stat(weak(c), (B.str * c.n("stat_loss_pct")) / 100)),
  silencer_brain_drain: (c) => {
    drain(c);
    c.wait = B.deathPeriod;
    c.factor("kill", 0.65);
  },
  silencer_curse_of_the_silent: (c) => cc(c, same, slow(c, secs(c))),
  silencer_glaives_of_wisdom: (c) => {
    cc(c, hit, stat(c.n("int_steal_duration"), c.n("int_steal")));
    drain(c, 12 * c.n("int_steal"));
  },
  silencer_global_silence: (c) =>
    cc(c, { aim: "locked", shape: "global" }, silence(c)),
  silencer_last_word: (c) => {
    cc(c, same, silence(c));
    const t = c.n("debuff_duration");
    c.factor("windup", 1 / (1 + t / 10), t);
  },
  skeleton_king_hellfire_blast: (c) =>
    cc(c, same, stun(c), later(slow(c), c.m("stun"))),
  skeleton_king_reincarnation: (c) => {
    cc(c, nearby("slow_radius"), slow(c), speed(c, c.m("slowTime")));
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.7);
  },
  skywrath_mage_ancient_seal: (c) =>
    cc(c, single, silence(c), resist(c, c.m("silence"), c.n("resist_debuff"))),
  skywrath_mage_concussive_shot: (c) => cc(c, same, slow(c)),
  slardar_amplify_damage: (c) => cc(c, single, armor(c, secs(c))),
  slardar_bash: (c) => {
    cc(c, same, stun(c));
    proc(c);
    stacks(c, c.n("attack_count") + 1);
  },
  slardar_slithereen_crush: (c) =>
    cc(
      c,
      same,
      stun(c),
      later(slow(c), c.m("stun")),
      later(speed(c, c.m("slowTime")), c.m("stun")),
    ),
  slark_essence_shift: (c) => {
    cc(c, hit, stat(weak(c), c.n("stat_loss") * B.attributes * B.hits));
    proc(c);
    stacks(c, B.hits);
  },
  slark_pounce: (c) =>
    cc(
      c,
      {
        aim: "intercept",
        shape: "single",
        size: "pounce_radius",
        speed: "pounce_speed",
      },
      stop("dLeash", c.m("root")),
    ),
  slark_saltwater_shiv: (c) => {
    const t = weak(c);
    cc(
      c,
      melee,
      slow(c, t, (100 * c.n("ms_steal")) / B.speed),
      deny(t, c.n("health_rest_steal")),
    );
  },
  snapfire_firesnap_cookie: (c) => cc(c, same, stun(c)),
  snapfire_lil_shredder: (c) => {
    const n = Math.min(c.n("buffed_attacks"), B.hits);
    cc(c, same, armor(c, c.n("armor_duration"), c.m("armorLoss") * n));
    c.factor("dHit", 0.85, n);
  },
  snapfire_mortimer_kisses: (c) =>
    cc(
      c,
      same,
      slow(c, c.n("burn_ground_duration") + c.n("burn_linger_duration")),
    ),
  snapfire_scatterblast: (c) => cc(c, same, slow(c), speed(c, c.m("slowTime"))),
  snapfire_spit_creep: (c) => cc(c, same, stun(c)),
  sniper_assassinate: (c) => cc(c, same, stun(c)),
  sniper_concussive_grenade: (c) => {
    cc(c, same, slow(c), stop("dDisarm", c.m("slowTime")));
    shift(c, c.n("knockback_distance"));
  },
  sniper_headshot: (c) => {
    const t = c.m("slowTime"),
      p = c.n("slow");
    cc(c, same, slow(c, t, p), speed(c, t, p));
    odds(c, c.n("proc_chance"));
    proc(c);
  },
  sniper_shrapnel: (c) => cc(c, same, slow(c)),
  spectre_spectral_dagger: (c) =>
    cc(c, same, slow(c, c.n("hero_path_duration"))),
  spirit_breaker_charge_of_darkness: (c) => {
    cc(c, { aim: "locked", shape: "line", size: "bash_radius" }, stun(c));
    c.factor("interrupt", 0.8);
  },
  spirit_breaker_greater_bash: (c) => {
    cc(c, same, stun(c));
    shift(c, c.n("knockback_distance"));
    odds(c, c.n("chance_pct"));
  },
  spirit_breaker_nether_strike: (c) => {
    cc(
      c,
      same,
      stop("dStun", c.n(other("spirit_breaker_greater_bash", "duration"))),
    );
    shift(c);
  },
  storm_spirit_electric_vortex: (c) => {
    cc(c, single, lock(c, "dHold"));
    shift(c);
  },
  storm_spirit_overload: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, same, slow(c, t), speed(c, t));
  },
  sven_storm_bolt: (c) => cc(c, same, stun(c)),
  techies_land_mines: (c) =>
    cc(
      c,
      circle("radius", "trap", "proximity_threshold"),
      resist(c, c.n("burn_duration")),
    ),
  techies_reactive_tazer: (c) =>
    cc(c, same, lock(c, "dDisarm"), stop("dPurge", B.control)),
  techies_sticky_bomb: (c) => {
    const t = c.n("countdown");
    cc(
      c,
      same,
      slow(c, t),
      later(slow(c, c.n("secondary_slow_duration"), c.n("secondary_slow")), t),
    );
  },
  techies_suicide: (c) => cc(c, same, stun(c)),
  templar_assassin_meld: (c) => cc(c, same, armor(c, c.n("debuff_duration"))),
  templar_assassin_psionic_trap: (c) => {
    cc(c, same, slow(c, c.n("trap_duration")));
    c.factor("dSetup", 0.85);
  },
  terrorblade_reflection: (c) => {
    const t = c.n("illusion_duration");
    cc(c, circle("range"), slow(c, t), speed(c, t));
  },
  terrorblade_terror_wave: (c) => cc(c, same, lock(c, "dFear")),
  tidehunter_anchor_smash: (c) =>
    cc(c, same, loss(c, c.n("reduction_duration"))),
  tidehunter_dead_in_the_water: (c) => {
    const t = c.m("lock");
    cc(
      c,
      single,
      lock(c, "dLeash"),
      slow(c, t, 100 * (1 - c.n("max_movement_speed") / B.speed)),
    );
    c.factor("ward", 0.85);
  },
  tidehunter_gush: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, same, slow(c, t), armor(c, t));
  },
  tidehunter_ravage: (c) => cc(c, same, stun(c)),
  tinker_deploy_turrets: (c) => {
    cc(c, same);
    shift(c);
  },
  tinker_laser: (c) => cc(c, same, blind(weak(c), c.n("miss_rate"))),
  tinker_warp_grenade: (c) => {
    const t = c.n("debuff_duration");
    cc(
      c,
      same,
      c.has("root") ? root(c) : slow(c),
      pct("dRange", t, c.n("range_reduction"), 0.3),
    );
    shift(c);
  },
  tiny_avalanche: (c) => {
    const n = c.n("tick_count");
    cc(
      c,
      same,
      stop("dStun", Math.min(c.n("total_duration"), n * c.m("stun"))),
    );
    c.factor("dTick", 0.9, n);
  },
  tiny_toss: (c) => {
    cc(c, melee, lock(c, "dStun"));
    shift(c, Math.min(B.travel, c.n("AbilityCastRange")));
    conditional(c);
  },
  treant_leech_seed: (c) => cc(c, same, root(c), stop("dDisarm", c.m("root"))),
  treant_natures_grasp: (c) =>
    cc(c, same, slow(c, Math.min(c.n("vines_duration"), B.window))),
  treant_overgrowth: (c) => cc(c, same, root(c), stop("dDisarm", c.m("root"))),
  troll_warlord_berserkers_rage: (c) => {
    cc(c, hit, root(c));
    odds(c, c.n("ensnare_chance"));
    proc(c);
    c.factor("dMelee", 1);
  },
  troll_warlord_whirling_axes_melee: (c) =>
    cc(c, same, blind(weak(c), c.n("blind_pct"))),
  troll_warlord_whirling_axes_ranged: (c) => cc(c, same, slow(c)),
  tusk_bitter_chill: (c) => {
    cc(c, nearby(), speed(c, B.window));
    c.use = constant;
  },
  tusk_ice_shards: (c) =>
    cc(
      c,
      {
        aim: "point",
        shape: "line",
        size: "shard_width",
        speed: "shard_speed",
      },
      stop("dBlock", c.m("blockTime")),
    ),
  tusk_snowball: (c) => cc(c, same, stun(c)),
  tusk_tag_team: (c) => {
    cc(
      c,
      zone(),
      slow(c, c.m("slowTime") * B.hits),
      amp(c, c.n("debuff_duration"), (100 * c.n("bonus_damage")) / B.attack),
    );
    c.factor("dHit", 0.85, B.hits);
  },
  tusk_walrus_kick: (c) => {
    cc(c, same, lock(c, "dStun"), later(slow(c), c.m("lock")));
    shift(c);
  },
  tusk_walrus_punch: (c) => cc(c, same, lock(c, "dStun")),
  undying_bite: (c) => {
    const t = c.m("silence");
    cc(
      c,
      same,
      silence(c),
      slow(c, t, c.n("zombie_slow")),
      pct("dDamage", t, c.n("zombie_damage_reduction"), 0.8),
    );
  },
  undying_decay: (c) => cc(c, same, stat(weak(c), c.n("str_steal"))),
  undying_flesh_golem: (c) => {
    const t = c.n("slow_duration");
    cc(c, hit, slow(c, t, c.n("slow")), amp(c, t));
  },
  undying_tombstone: (c) => {
    cc(
      c,
      zone(),
      slow(c, c.n(unit("undying_tombstone_zombie_deathstrike", "duration"))),
    );
    c.factor("ward", 0.8);
  },
  ursa_earthshock: (c) => cc(c, same, slow(c, c.n("AbilityDuration"))),
  vengefulspirit_magic_missile: (c) => cc(c, same, stun(c)),
  vengefulspirit_nether_swap: (c) => {
    cc(c, same, stop("dStun", B.miniStun));
    shift(c);
  },
  vengefulspirit_retribution: (c) => {
    cc(c, trigger, amp(c, B.window));
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.65);
  },
  vengefulspirit_wave_of_terror: (c) => {
    const t = c.n("AbilityDuration");
    cc(c, line("wave_width", "wave_speed"), loss(c, t), armor(c, t));
  },
  venomancer_noxious_plague: (c) =>
    cc(c, same, slow(c, c.n("debuff_duration"))),
  venomancer_plague_ward: (c) => {
    cc(c, same, slow(c, c.n(other("venomancer_poison_sting", "duration"))));
    c.factor("unitFixed", 0.8);
  },
  venomancer_poison_sting: (c) => {
    cc(c, same, slow(c, secs(c)));
    proc(c);
  },
  venomancer_venomous_gale: (c) => {
    cc(c, same, slow(c, secs(c), c.m("slow") / 2));
    c.factor("dScaling", 1);
  },
  viper_corrosive_skin: (c) => cc(c, same, speed(c, secs(c))),
  viper_nethertoxin: (c) => cc(c, same, speed(c, secs(c))),
  viper_nose_dive: (c) => cc(c, same, speed(c, c.n("effect_duration"))),
  viper_poison_attack: (c) => {
    cc(c, same, slow(c, secs(c)), resist(c, secs(c)));
    if (c.data.standard) c.factor("dHit", 0.85, B.hits);
    else c.use = { interval: B.attackTime, recovery: "attack", cost: "cast" };
  },
  viper_viper_strike: (c) => {
    const t = secs(c);
    cc(
      c,
      same,
      stop("dBreak", t),
      slow(c, t, c.m("slow") / 2),
      speed(c, t, c.m("attackSlow") / 2),
    );
    c.factor("dScaling", 1);
  },
  visage_grave_chill: (c) => {
    const t = c.n("chill_duration");
    cc(c, single, speed(c, t), slow(c, t, c.n("movespeed_bonus")));
  },
  visage_summon_familiars_stone_form: (c) => cc(c, same, stun(c)),
  void_spirit_aether_remnant: (c) => cc(c, same, lock(c, "dForce")),
  void_spirit_astral_step: (c) => cc(c, same, slow(c, c.n("pop_damage_delay"))),
  warlock_fatal_bonds: (c) => {
    const n = Math.min(B.units, c.n("count"));
    cc(
      c,
      chain("search_aoe"),
      amp(c, weak(c), c.n("damage_share_percentage") * (n - 1)),
    );
    c.factor("unitShared", 0.8);
  },
  warlock_rain_of_chaos: (c) =>
    cc(c, circle("aoe", "point", "stun_delay"), stun(c)),
  warlock_upheaval: (c) => {
    const n = clamp(c.n("AbilityChannelTime"), B.window),
      v = c.n("slow_per_second"),
      cap = c.m("slow");
    let sum = 0;
    for (let i = 1; i <= n; i++) sum += Math.min(cap, i * v);
    cc(c, same, slow(c, n + secs(c), sum / n));
    c.factor("dTick", 1, n);
  },
  weaver_the_swarm: (c) => {
    const n = Math.floor(B.window / c.n("attack_rate"));
    cc(
      c,
      line("radius", "speed"),
      armor(c, secs(c), (c.m("armorLoss") * (n + 1)) / 2),
    );
    c.factor("ward", 0.75);
    c.factor("dTick", 1, n);
  },
  weaver_threads_of_fate: (c) => {
    cc(c, trigger, slow(c));
    spell(c);
  },
  windrunner_gale_force: (c) => {
    cc(c, zone());
    shift(c);
  },
  windrunner_powershot: (c) => cc(c, same, slow(c)),
  windrunner_shackleshot: (c) => {
    const a = c.n("fail_stun_duration"),
      b = c.n("stun_duration");
    cc(c, single, stop("dStun", (a + b) / 2));
    c.factor("dTie", 1);
  },
  winter_wyvern_arctic_burn: (c) =>
    cc(c, same, slow(c, c.n("damage_duration"))),
  winter_wyvern_splinter_blast: (c) => cc(c, same, slow(c)),
  winter_wyvern_winters_curse: (c) => {
    const t = Math.min(
      c.n("max_duration"),
      c.m("lock") + (B.units - 1) * c.n("bonus_duration_per_hero"),
    );
    cc(
      c,
      circle("radius", "locked"),
      stop("dForce", t),
      stop("dPurge", B.control),
    );
    c.factor("unitShared", 0.85);
  },
  wisp_tether: (c) =>
    cc(
      c,
      { aim: "align", shape: "single" },
      slow(c, c.m("slowTime"), c.n("slow")),
    ),
  witch_doctor_paralyzing_cask: (c) => cc(c, same, stun(c)),
  zuus_heavenly_jump: (c) => cc(c, same, slow(c, secs(c)), speed(c, secs(c))),
  zuus_lightning_bolt: (c) => cc(c, same, stun(c)),
  meepo_megameepo_fling: (c) => {
    cc(c, same, slow(c, c.n("fling_slow_duration")));
    c.use = {
      interval: other("meepo_megameepo", "AbilityCooldown"),
      mana: other("meepo_megameepo", "AbilityManaCost"),
      recovery: "linked",
      cost: "linked",
    };
  },
  nyx_assassin_neuro_sting: (c) => {
    drain(c);
    spell(c);
  },
};
