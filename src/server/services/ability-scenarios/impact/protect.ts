import { B } from "@/domain/ability-purpose/benchmark";
import { physicalDamageMultiplier } from "@/domain/attribute-mechanics";
import { damageFactor } from "../mitigation";
import { add, mul, other } from "../formula";
import {
  clamp,
  constant,
  everyAttack,
  everySpell,
  type Context,
  type Rules,
} from "./common";

// Five seconds, three incoming attacks and one spell. These are HP losses
// AFTER baseline defenses. Extra armor uses the ratio at the two armor values.
const attacks = B.enemyAttack * B.hits,
  magic = B.spell,
  all = attacks + magic;
const dealt = B.attack * damageFactor("physical");
const span = (t: number) => clamp(t, B.window);
const exposure = (t: number) => span(t) / B.window;
const secs = (c: Context) => c.n("duration");
const active = (c: Context) => c.m("saveTime");
const ally = (c: Context) => c.factor("ally", 1.12);
const exposed = (c: Context) => c.factor("maintain", 0.82);
const timed = (c: Context) => c.factor("reactive", 0.7);
const kill = (c: Context) => {
  c.factor("kill", 0.6);
  c.wait = B.deathPeriod;
};
const attack = (c: Context) => {
  c.factor("onHit", 0.9);
  c.use = everyAttack;
};
const steady = (c: Context) => {
  c.use = constant;
};
const cast = (c: Context) => {
  c.use = everySpell;
};
const channel = (c: Context, t: number) =>
  c.factor("channel", 1 - (0.4 * t) / (t + 2), t);
const delay = (c: Context, t: number) =>
  c.factor("windup", 1 - (0.5 * t) / (t + 3), t);
const hazard = (c: Context, cost: number) =>
  c.factor("healthSpending", 1 / (1 + cost / B.missingHp), cost);
const restore = (v: number) => Math.min(v, B.missingHp);
function heal(c: Context, v = c.m("heal")) {
  c.add("heal", restore(v), v);
}
function regen(c: Context, t: number = B.window, r = c.m("regen")) {
  c.add("hot", restore(r * span(t)), r, span(t));
}
function revive(c: Context, v: number = B.maxHp, t = c.m("revival")) {
  c.add("revive", v, v);
  c.factor("saveDelay", 1 / (1 + t / 10), t);
  c.factor("danger", 0.68);
  c.wait = B.deathPeriod;
}
function pool(c: Context, v = c.m("health")) {
  c.add("healthPool", Math.min(v, all), v);
}
function amp(c: Context, p = c.m("healAmp")) {
  c.add("healBonus", (B.spell * p) / 100, p, B.spell);
}
function barrier(
  c: Context,
  cap = c.m("shield"),
  t = c.m("barrierTime"),
  type: "barrier" | "physicalBarrier" | "magicBarrier" = "barrier",
  share = 1,
) {
  const threat =
    type === "physicalBarrier"
      ? attacks
      : type === "magicBarrier"
        ? magic
        : all;
  c.add(type, Math.min(cap, threat * exposure(t) * share), cap, span(t));
}
function armor(c: Context, t: number = B.window, v = c.m("armor")) {
  const saved =
    1 -
    physicalDamageMultiplier(B.armor + v) / physicalDamageMultiplier(B.armor);
  c.add("armor", attacks * saved * exposure(t), v, span(t));
}
function resist(c: Context, t: number = B.window, v = c.m("resistance")) {
  c.add("resist", magic * clamp(v / 100) * exposure(t), v, span(t));
}
function evade(c: Context, t: number = B.window) {
  const v = c.m("evasion");
  c.add("evade", attacks * clamp(v / 100) * exposure(t), v, span(t));
}
function physical(c: Context, t: number = B.window, p = 100) {
  c.add("physical", attacks * clamp(p / 100) * exposure(t), p, span(t));
}
function reduce(c: Context, t: number = B.window, p = c.m("reduction")) {
  c.add("mitigate", all * clamp(p / 100) * exposure(t), p, span(t));
}
function block(c: Context, n = c.m("block")) {
  c.add("block", n, n);
}
function leech(c: Context, d = dealt * B.hits, p = c.m("leech")) {
  c.add("drain", restore((d * p) / 100), p, d);
}
function immune(c: Context, t = active(c)) {
  c.add("safe", all * exposure(t), t);
}
function untargetable(c: Context, t = active(c)) {
  c.add("noTarget", (attacks + magic * 0.5) * exposure(t), t);
}
function survive(c: Context, t = active(c)) {
  c.add("avoidDeath", all * 0.65 * exposure(t), t);
}
function defer(c: Context, p: number, t = active(c)) {
  c.add("deferral", all * clamp(p / 100) * exposure(t) * 0.45, p, span(t));
}
function cleanse(c: Context, strong = false, t: number = B.control) {
  c.add(strong ? "strongCleanse" : "cleanse", (strong ? 90 : 45) * t, t);
}
function status(c: Context, seconds = (B.control * c.m("status")) / 100) {
  c.add("controlBlock", 90 * seconds, seconds);
}
function slow(c: Context, t: number = B.window, v = c.m("slowResistance")) {
  c.add("slowBlock", 45 * Math.min(t, B.control) * clamp(v / 100), v, span(t));
}
function spellGuard(c: Context, t: number) {
  resist(c, t);
  status(c, Math.min(t, B.control));
}
function ghost(c: Context, t: number, p: number) {
  physical(c, t);
  c.factor("antiMagic", 1 - clamp((magic * p) / 100 / all), p);
}
function linked(c: Context, owner: string) {
  c.use = {
    interval: other(owner, "AbilityCooldown"),
    mana: other(owner, "AbilityManaCost"),
    recovery: "linked",
    cost: "linked",
  };
}
function dodge(c: Context) {
  block(c);
  timed(c);
}
function cleanseImage(c: Context) {
  immune(c);
  cleanse(c);
}
export const protect: Rules = {
  abaddon_aphotic_shield: (c) => {
    barrier(c);
    cleanse(c, true);
    ally(c);
  },
  abaddon_borrowed_time: (c) => {
    const t = active(c);
    const prevented = all * exposure(t);
    c.add("converted", prevented, t);
    heal(c, prevented);
    cleanse(c, true);
    c.factor("danger", 0.8);
  },
  abaddon_death_coil: (c) => {
    heal(c);
    ally(c);
    hazard(
      c,
      (c.m("heal") *
        c.n(c.field("self_damage_pct") ? "self_damage_pct" : "self_damage")) /
        100,
    );
  },
  abyssal_underlord_raid_boss: (c) => {
    if (c.field("barrier_max_health_pct"))
      barrier(
        c,
        (B.maxHp * c.n("barrier_max_health_pct")) / 100,
        c.m("barrierTime"),
        "physicalBarrier",
      );
    else reduce(c, c.m("barrierTime"), c.n("damage_reduction"));
    c.wait = B.deathPeriod;
    c.factor("prerequisite", 0.75);
  },
  alchemist_berserk_potion: (c) => {
    regen(c, secs(c));
    cleanse(c);
    ally(c);
  },
  alchemist_chemical_rage: (c) => {
    regen(c, secs(c));
    cleanse(c);
  },
  antimage_counterspell: (c) => {
    const t = secs(c);
    resist(c);
    c.add(
      "protectedSpell",
      (magic * (1 - clamp(c.m("resistance") / 100)) * t) / (t + 0.7),
    );
    c.factor("timeExposure", 1, t);
  },
  arc_warden_magnetic_field: (c) => {
    evade(c, secs(c));
    c.area("radius");
    c.factor("position", 0.75);
  },
  axe_berserkers_call: (c) => {
    armor(c, secs(c));
    c.factor("onDamage", 0.9);
  },
  axe_culling_blade: (c) => {
    armor(c, c.n("speed_duration"));
    c.factor("kill", 0.6);
    c.area("speed_aoe");
  },
  bane_brain_sap: (c) => {
    heal(c);
    c.factor("unitTarget", 0.9);
  },
  bex_howling_mass: (c) => {
    barrier(c);
    slow(c, c.m("barrierTime"), c.n("slow_resistance"));
    delay(c, c.n("transform_duration"));
  },
  bloodseeker_sanguivore: (c) => {
    heal(c);
    kill(c);
  },
  brewmaster_liquid_courage: (c) => {
    status(c);
    c.wait = B.window;
    c.factor(c.field("trigger_duration") ? "onDamage" : "conditionalHp", 0.75);
  },
  brewmaster_primal_split: (c) => {
    survive(c);
    c.factor("prerequisite", 0.85);
    delay(c, c.n("split_duration"));
  },
  bristleback_bristleback: (c) => {
    reduce(c, B.window, (c.m("reduction") + c.n("side_damage_reduction")) / 2);
    c.factor("position", 0.8);
    steady(c);
  },
  broodmother_insatiable_hunger: (c) => {
    leech(c);
    c.factor("onHit", 0.9);
  },
  broodmother_spiders_milk: (c) => {
    heal(c);
    kill(c);
  },
  centaur_mount: (c) => {
    immune(c);
    ally(c);
    c.factor("limit", 0.8);
  },
  chaos_knight_chaos_strike: (c) => {
    const p = c.n("chance"),
      crit = (c.n("crit_max") + c.n("crit_min")) / 200;
    leech(c, (dealt * crit * B.hits * p) / 100);
    c.factor("chance", 1, p);
    attack(c);
    c.wait = B.hits;
  },
  chaos_knight_phantasm: cleanseImage,
  chen_divine_favor: (c) => {
    armor(c, secs(c));
    regen(c);
    amp(c, c.n("heal_amp"));
    ally(c);
  },
  chen_hand_of_god: (c) => {
    heal(c);
    regen(c, c.n("hot_duration"));
    c.factor("party", 1.8, 5);
  },
  chen_zealot: (c) => {
    revive(c, c.m("heal"), 0);
    c.factor("nonHero", 0.45);
  },
  clinkz_death_pact: (c) => {
    if (c.has("heal")) heal(c);
    else pool(c);
    c.factor("unitAcquire", 0.85);
  },
  crystal_maiden_crystal_clone: dodge,
  crystal_maiden_glacial_guard: (c) => {
    barrier(
      c,
      (B.castMana * c.n("mana_multiplier")) / 100,
      c.m("barrierTime"),
      "physicalBarrier",
    );
    cast(c);
  },
  dark_seer_aggrandize: (c) => {
    heal(c, (B.maxHp * c.m("healPct")) / 100);
    c.wait = B.farmTime / 5;
    c.factor("jumpStart", 0.6);
  },
  dark_willow_pixie_dust: (c) => {
    amp(c);
    steady(c);
  },
  dark_willow_shadow_realm: (c) => {
    untargetable(c);
    delay(c, c.n("fade_time"));
    exposed(c);
  },
  dawnbreaker_luminosity: (c) => {
    leech(c, (dealt * c.n("bonus_damage")) / 100);
    c.area("heal_radius", 0.45, c.n("allied_healing_pct") / 100);
    attack(c);
    c.wait = c.n("attack_count") * B.attackTime;
    c.factor("ramp", 0.85);
  },
  dawnbreaker_solar_guardian: (c) => {
    heal(c);
    c.area("radius");
    delay(c, c.n("AbilityChannelTime") + c.n("airtime_duration"));
    c.factor("interrupt", 0.85);
  },
  dazzle_innate_weave: (c) => {
    armor(c, secs(c), B.hits * c.m("armor"));
    cast(c);
    c.factor("skillGroup", 0.8, B.hits);
  },
  dazzle_nothl_projection: (c) => {
    heal(c);
    c.factor("prerequisite", 0.6);
    c.factor("deferredHeal", 0.85);
  },
  dazzle_shadow_wave: (c) => {
    heal(c);
    ally(c);
    c.area("bounce_radius", 0.45, 1, "chain");
  },
  dazzle_shallow_grave: (c) => {
    survive(c);
    amp(c, 5 * c.n("heal_amplify"));
    ally(c);
    c.factor("danger", 0.85);
  },
  death_prophet_exorcism: (c) => {
    heal(c);
    delay(c, c.n("AbilityDuration"));
    c.factor("deferredHeal", 0.8);
  },
  death_prophet_spirit_siphon: (c) => {
    const t = c.n("haunt_duration");
    regen(c, t, c.has("regen") ? c.m("regen") : c.m("heal") / t);
    exposed(c);
  },
  death_prophet_witchcraft: (c) => {
    leech(c, (B.hits * dealt * c.n("attack_damage_pct")) / 100);
    attack(c);
    c.wait = B.hits;
  },
  doom_bringer_scorched_earth: (c) => regen(c, secs(c)),
  dragon_knight_dragon_blood: (c) => {
    regen(c);
    armor(c);
    steady(c);
  },
  elder_titan_ancestral_spirit: (c) => {
    armor(c, c.n("buff_duration"));
    c.factor("prerequisite", 0.75);
  },
  elder_titan_momentum: (c) => {
    armor(c);
    steady(c);
  },
  ember_spirit_flame_guard: (c) =>
    barrier(
      c,
      c.m("shield"),
      c.m("barrierTime"),
      "magicBarrier",
      c.n("shield_pct_absorb") / 100,
    ),
  enchantress_bunny_hop: dodge,
  enchantress_natures_attendants: (c) => {
    regen(c, c.n("heal_duration"), c.m("regen") * c.n("wisp_count"));
    c.factor("sharedPool", 0.9);
  },
  faceless_void_distortion_field: (c) => {
    const t = active(c);
    c.add("missile", Math.min(attacks, (attacks * t) / B.window), t);
    steady(c);
  },
  faceless_void_time_walk: (c) => {
    heal(c);
    c.factor("timed", 0.85);
  },
  hoodwink_mistwoods_wayfarer: (c) => {
    evade(c);
    c.factor("location", 0.75);
    steady(c);
  },
  huskar_berserkers_blood: (c) => {
    if (c.has("regen")) regen(c);
    resist(c);
    steady(c);
  },
  huskar_life_break: (c) => {
    spellGuard(c, c.n("AbilityCastRange") / c.n("charge_speed"));
    cleanse(c);
    hazard(c, (B.hp * c.n("tooltip_health_cost_percent")) / 100);
  },
  invoker_ghost_walk: (c) => {
    regen(c, secs(c));
    exposed(c);
  },
  invoker_quas: (c) => {
    regen(c);
    steady(c);
  },
  juggernaut_blade_fury: (c) => {
    spellGuard(c, secs(c));
    cleanse(c);
  },
  juggernaut_healing_ward: (c) => {
    regen(c, c.n("AbilityDuration"), (B.maxHp * c.m("regenPct")) / 100);
    c.area("healing_ward_aura_radius");
    c.factor("ward", 0.75);
  },
  juggernaut_omni_slash: (c) => {
    immune(c);
    cleanse(c);
    c.factor("unitTarget", 0.85);
  },
  kez_falcon_rush: (c) => slow(c, secs(c)),
  kez_raptor_dance: (c) => {
    immune(c, c.n("invuln_period"));
    cleanse(c);
    leech(
      c,
      c.n("strikes") *
        (c.n("base_damage") +
          (B.targetMaxHp * c.n("max_health_damage_pct")) / 100) *
        damageFactor("physical"),
    );
    delay(c, c.n("AbilityCastPoint"));
    c.factor("interrupt", 0.8);
  },
  kez_ravens_veil: (c) => cleanse(c, false, c.m("cleanse")),
  kez_shodo_sai: (c) => {
    physical(c, active(c));
    timed(c);
    c.factor("position", 0.85);
    c.use = { cost: "cast" };
  },
  kunkka_admirals_rum: (c) => {
    defer(c, c.n("ghostship_absorb"));
    c.factor("conditionalHp", 0.75);
  },
  kunkka_ghostship: (c) => {
    defer(
      c,
      c.n(other("kunkka_admirals_rum", "ghostship_absorb")) * c.n("rum_factor"),
    );
    c.factor("position", 0.85);
    c.factor("party", 1.4, B.units);
  },
  largo_catchy_lick: (c) => {
    cleanse(c);
    regen(c, c.n("buff_duration"));
    ally(c);
  },
  largo_song_double_time: (c) => {
    slow(c, c.n("slow_resistance_burst_duration"));
    c.area("radius");
  },
  largo_song_good_vibrations: (c) => {
    heal(c);
    c.area("radius");
  },
  legion_commander_moment_of_courage: (c) => {
    const hits = c.n("trigger_attacks");
    leech(c, (dealt * B.hits) / hits);
    c.wait = (hits * B.window) / B.hits;
    c.factor("onDamage", 0.9);
  },
  legion_commander_outfight_them: (c) => {
    armor(c, secs(c));
    c.area("radius", 0.45, c.n("ally_factor") / 100);
    cast(c);
  },
  legion_commander_press_the_attack: (c) => {
    cleanse(c, true);
    regen(c, secs(c));
    ally(c);
  },
  leshrac_greater_lightning_storm: (c) => {
    if (c.has("saveTime")) ghost(c, active(c), c.n("magic_amp"));
    else cleanse(c, false, c.m("cleanse"));
  },
  lich_frost_shield: (c) => {
    physical(c, secs(c), c.m("reduction"));
    ally(c);
  },
  life_stealer_feast: (c) => {
    heal(c, (B.hits * B.targetMaxHp * c.m("healPct")) / 100);
    attack(c);
    c.wait = B.hits;
  },
  life_stealer_infest: (c) => {
    regen(c, B.window, (B.maxHp * c.m("regenPct")) / 100);
    pool(c);
    cleanse(c);
    c.factor("inactiveSave", 0.72);
    c.factor("unitTarget", 0.85);
  },
  life_stealer_open_wounds: (c) => {
    leech(c);
    c.factor("party", 1.3, 2);
    exposed(c);
  },
  life_stealer_rage: (c) => {
    spellGuard(c, secs(c));
    cleanse(c);
  },
  lina_flame_cloak: (c) => resist(c, c.n("flame_cloak_duration")),
  lone_druid_spirit_bear_summon_druid: (c) => {
    revive(c, c.m("heal"), 0);
    c.factor("prerequisite", 0.7);
  },
  lone_druid_spirit_link: (c) => {
    leech(c);
    attack(c);
    c.factor("unitLink", 0.85);
  },
  lone_druid_true_form: (c) => {
    armor(c, secs(c));
    pool(c, c.n("bonus_hp"));
    delay(c, c.n("transformation_time"));
  },
  lycan_feral_impulse: (c) => {
    regen(c);
    steady(c);
    c.factor("aura", 1.15);
  },
  lycan_pack_hunter: (c) => {
    heal(c, (((B.attack * c.m("leech")) / 100) * B.hits * (B.hits - 1)) / 2);
    attack(c);
    c.wait = B.hits;
    c.factor("ramp", 0.85);
  },
  lycan_shapeshift: (c) => {
    pool(c);
    delay(c, c.n("transformation_time"));
  },
  magnataur_solid_core: (c) => {
    slow(c);
    steady(c);
  },
  marci_bodyguard: (c) => {
    barrier(c);
    leech(c, dealt * B.hits, (c.m("leech") * c.n("max_partner_penalty")) / 100);
    ally(c);
    c.factor("sharedPool", 0.9);
  },
  mars_arena_of_blood: (c) => {
    physical(c, active(c));
    c.area("radius");
    c.factor("position", 0.65);
  },
  mars_bulwark: (c) => {
    physical(
      c,
      B.window,
      (c.m("reduction") + c.n("physical_damage_reduction_side")) / 2,
    );
    const p = c.n("redirect_chance");
    c.add("deflection", (B.enemyAttack * p) / 100, p);
    c.factor("position", 0.75);
    steady(c);
  },
  mars_dauntless: (c) => {
    regen(c);
    c.factor("prerequisite", 0.7);
    steady(c);
  },
  medusa_mana_shield: (c) => {
    const p = c.n("absorption_pct"),
      max = c.m("shield");
    c.add("manaBarrier", Math.min(max, (all * p) / 100), p, max);
    steady(c);
    c.factor("spent", 0.75);
  },
  meepo_fling_release: (c) => {
    block(c);
    c.factor("prerequisite", 0.85);
  },
  meepo_geomancy: (c) => {
    regen(c);
    steady(c);
    c.factor("location", 0.75);
  },
  meepo_petrify: (c) => {
    immune(c, secs(c));
    heal(c, (B.maxHp * c.m("healPct")) / 100);
    cleanse(c);
    c.factor("inactiveSave", 0.72);
  },
  meepo_ransack: (c) => {
    heal(c, B.hits * c.m("heal"));
    attack(c);
    c.wait = B.hits;
    c.factor("unitLink", 0.85);
  },
  monkey_king_jingu_mastery: (c) => {
    const n = Math.min(B.hits, c.n("charges")),
      need = c.n("required_hits");
    leech(c, n * (B.attack + c.n("bonus_damage")) * damageFactor("physical"));
    c.factor("ramp", B.hits / (need + B.hits));
    attack(c);
    c.wait = need + n;
  },
  monkey_king_transfiguration: (c) => {
    immune(c);
    linked(c, "monkey_king_wukongs_command");
    c.factor("prerequisite", 0.75);
  },
  monkey_king_wukongs_command: (c) => {
    armor(c, secs(c));
    c.factor("location", 0.8);
  },
  morphling_ebb_and_flow: (c) => {
    slow(c);
    steady(c);
  },
  morphling_waveform: (c) => {
    immune(c);
    timed(c);
  },
  muerta_pierce_the_veil: (c) => {
    physical(c, active(c));
    cleanse(c);
  },
  muerta_spectral_slug: (c) => {
    physical(c, active(c));
    c.factor("enemyOnly", 0);
  },
  naga_siren_eelskin: (c) => {
    evade(c);
    steady(c);
  },
  naga_siren_mirror_image: cleanseImage,
  necrolyte_death_pulse: (c) => {
    heal(c);
    c.area("area_of_effect");
  },
  necrolyte_death_seeker: (c) => {
    heal(c);
    c.factor("unitTarget", 0.85);
  },
  necrolyte_ghost_shroud: (c) => {
    ghost(c, active(c), Math.abs(c.n("bonus_damage")));
    amp(c);
  },
  necrolyte_sadist: (c) => {
    regen(c, c.n("regen_duration"));
    c.wait = B.farmTime / 60;
    c.factor("kill", 0.85);
  },
  night_stalker_midnight_feast: (c) => {
    heal(c, (B.maxHp * c.m("healPct")) / 100);
    c.factor("night", 0.65);
    c.factor("unitAcquire", 0.85);
  },
  nyx_assassin_burrow: (c) => {
    reduce(c);
    const p = c.has("healPct")
      ? c.m("healPct")
      : c.n("scarab_metabolism_multiplier") *
        c.n(other("nyx_assassin_scarab_metabolism", "health_regen_pct"));
    regen(c, B.window, (B.maxHp * p) / 100);
    delay(c, c.n("AbilityCastPoint"));
    c.factor("stationary", 0.8);
  },
  nyx_assassin_scarab_metabolism: (c) => {
    regen(c, B.window, (B.maxHp * c.m("regenPct")) / 100);
    steady(c);
    c.factor("rest", 0.7);
  },
  nyx_assassin_spiked_carapace: (c) => {
    block(c, magic * clamp(active(c) / 2));
    c.factor("oncePerTarget", 1);
    timed(c);
  },
  obsidian_destroyer_objurgation: (c) =>
    barrier(c, c.m("shield") + (B.maxMana * c.n("mana_to_barrier")) / 100),
  ogre_magi_smash: (c) => {
    barrier(c, c.m("shield"), secs(c), "physicalBarrier");
    ally(c);
  },
  omniknight_guardian_angel: (c) => {
    physical(c, active(c));
    c.area("radius");
    ally(c);
  },
  omniknight_hammer_of_purity: (c) => {
    heal(c);
    c.factor("onHit", 0.85);
  },
  omniknight_martyr: (c) => {
    spellGuard(c, secs(c));
    regen(c, secs(c));
    ally(c);
  },
  omniknight_purification: (c) => {
    heal(c);
    ally(c);
  },
  oracle_diviners_deck: (c) => {
    barrier(c, c.m("shield"), secs(c));
    c.wait = secs(c);
    c.factor("selectCard", 0.6);
  },
  oracle_false_promise: (c) => {
    defer(c, 100, secs(c));
    cleanse(c, true);
    amp(c);
    ally(c);
  },
  oracle_fates_edict: (c) => {
    resist(c, secs(c));
    ally(c);
    c.factor("inactiveSave", 0.8);
  },
  oracle_fortunes_end: (c) => {
    cleanse(c, false, c.m("cleanse"));
    ally(c);
  },
  oracle_purifying_flames: (c) => {
    regen(c, secs(c));
    ally(c);
    hazard(c, c.n("damage") * damageFactor("magical"));
  },
  oracle_rain_of_destiny: (c) => {
    regen(c, secs(c));
    amp(c);
    c.area("radius");
    exposed(c);
  },
  pangolier_fortune_favors_the_bold: (c) => {
    block(c);
    steady(c);
  },
  pangolier_gyroshell: (c) => {
    spellGuard(c, secs(c));
    cleanse(c);
  },
  pangolier_rollup: (c) => spellGuard(c, secs(c)),
  pangolier_shield_crash: (c) => {
    barrier(c);
    c.factor("unitTarget", 0.8);
  },
  phantom_assassin_blur: (c) => {
    untargetable(c, c.n("fade_duration"));
    block(c);
    timed(c);
  },
  phantom_assassin_immaterial: (c) => {
    evade(c);
    steady(c);
  },
  phantom_lancer_doppelwalk: cleanseImage,
  phantom_lancer_phantom_edge: (c) => {
    evade(c, c.n("max_distance") / (B.speed + c.n("bonus_speed")));
    c.factor("onHit", 0.85);
  },
  phoenix_sun_ray: (c) => {
    regen(
      c,
      c.n("AbilityDuration"),
      c.m("regen") + (B.maxHp * c.m("regenPct")) / 100,
    );
    c.area("radius", 0.45, 1, "path");
    exposed(c);
    hazard(c, (B.hp * c.n("hp_cost_perc_per_second") * B.window) / 100);
  },
  phoenix_supernova: (c) => {
    heal(c);
    cleanse(c, true);
    delay(c, c.n("AbilityDuration"));
    const hits = c.n("max_hero_attacks");
    c.factor("ward", hits / (hits + 4));
  },
  primal_beast_colossal: (c) => {
    slow(c);
    steady(c);
  },
  primal_beast_uproar: (c) => {
    armor(c, c.n("roar_duration"));
    c.wait = B.window;
    c.factor("onDamage", 0.85);
  },
  puck_phase_shift: (c) => {
    immune(c);
    c.factor("inactiveSave", 0.75);
  },
  puck_puckish: (c) => {
    heal(c, (B.maxHp * c.m("healPct")) / 100);
    c.wait = B.window;
    timed(c);
  },
  pudge_dismember: (c) => {
    heal(c);
    channel(c, c.n("AbilityChannelTime"));
  },
  pudge_flesh_heap: (c) => {
    const n = c.m("block");
    c.add(
      "blockHits",
      Math.min(n, B.enemyAttack) * B.hits + Math.min(n, magic),
      n,
      B.hits + 1,
    );
  },
  pudge_innate_graft_flesh: (c) => {
    pool(c);
    kill(c);
  },
  pugna_decrepify: (c) => {
    ghost(c, c.n("AbilityDuration"), Math.abs(c.n("bonus_spell_damage_pct")));
    amp(c);
    ally(c);
    c.factor("inactiveSave", 0.85);
  },
  pugna_life_drain: (c) => {
    const t = c.n("AbilityDuration");
    if (c.has("regen")) regen(c, t);
    else heal(c);
    channel(c, t);
    ally(c);
    c.factor("effort", 0.75);
  },
  queenofpain_succubus: (c) => {
    leech(c, B.spell * damageFactor("magical"));
    cast(c);
  },
  rattletrap_armor_power: (c) => {
    armor(c);
    steady(c);
  },
  ringmaster_the_box: (c) => {
    const t = c.n("invis_duration");
    resist(c, t);
    slow(c, t);
    c.add("noTarget", attacks * exposure(t), t);
    ally(c);
    c.factor("inactiveSave", 0.75);
  },
  shadow_demon_demonic_cleanse: (c) => {
    heal(c);
    cleanse(c);
    delay(c, c.n("AbilityDuration"));
    ally(c);
  },
  shadow_shaman_fowl_play: (c) => {
    immune(c);
    reduce(c, c.n("damage_reduction_duration"), c.n("damage_reduction_pct"));
    cleanse(c, true);
    c.factor("danger", 0.7);
  },
  shadow_shaman_shackles: (c) => {
    heal(c);
    channel(c, c.n("channel_time"));
  },
  shredder_reactive_armor: (c) => {
    const n = Math.min(
      c.n("stack_limit"),
      ((B.hits + 1) / 2) * c.n("stacks_per_hero_attack"),
    );
    armor(c, B.window, n * c.m("armor"));
    regen(c, B.window, n * c.m("regen"));
    c.factor("useCharges", 1, n);
    steady(c);
  },
  silencer_brain_drain: (c) => {
    reduce(c, B.control);
    c.factor("prerequisite", 0.8);
    cast(c);
  },
  skeleton_king_bone_guard: (c) => {
    revive(c, B.creepHp);
    c.factor("nonHero", 0.45);
    c.factor("unitCharges", 0.8, 1);
  },
  skeleton_king_reincarnation: (c) => revive(c),
  skeleton_king_vampiric_spirit: (c) => {
    leech(c);
    survive(c, secs(c));
    c.factor("danger", 0.65);
    attack(c);
    c.wait = B.window;
  },
  skywrath_mage_shield_of_the_scion: (c) => {
    barrier(c, B.hits * c.m("shield"), c.m("barrierTime"), "magicBarrier");
    cast(c);
    c.factor("useCharges", 0.85, B.hits);
  },
  slardar_seaborn_sentinel: (c) => {
    armor(c);
    regen(c);
    steady(c);
    c.factor("location", 0.75);
  },
  slardar_sprint: (c) => slow(c, secs(c)),
  slark_dark_pact: (c) => {
    cleanse(c, true, c.m("cleanse"));
    delay(c, c.n("delay"));
  },
  slark_shadow_dance: (c) => {
    regen(c, secs(c));
    delay(c, c.n("activation_delay"));
    exposed(c);
  },
  spectre_dispersion: (c) => {
    reduce(c);
    steady(c);
  },
  spirit_breaker_bulldoze: (c) =>
    status(c, c.has("cleanse") ? c.m("cleanse") : undefined),
  spirit_breaker_planar_pocket: (c) => {
    resist(c, secs(c));
    c.factor("rescue", 1.1);
  },
  sven_gods_strength: (c) => slow(c, c.n("AbilityDuration")),
  sven_warcry: (c) => {
    armor(c, secs(c));
    c.area("radius");
  },
  techies_minefield_sign: (c) => {
    immune(c);
    c.factor("nonHero", 0.3);
    c.factor("prerequisite", 0.75);
  },
  templar_assassin_inner_peace: (c) => {
    regen(
      c,
      B.window - c.n("time_until_meditation") - c.n("time_until_max_bonus") / 2,
    );
    steady(c);
    c.factor("stationary", 0.65);
  },
  templar_assassin_refraction: (c) => {
    const n = Math.min(c.n("instances"), B.hits + 1);
    barrier(c, n * c.m("shield"));
    c.factor("useCharges", 1, n);
  },
  terrorblade_demon_zeal: (c) => {
    regen(c, secs(c));
    hazard(c, (B.hp * c.n("health_cost_pct")) / 100);
    c.factor("limit", 0.85);
  },
  terrorblade_sunder: (c) => {
    heal(c);
    c.factor("conditionalHp", 0.75);
    c.factor("unitTarget", 0.85);
  },
  tidehunter_kraken_shell: (c) => {
    const t = exposure(c.n("active_duration")),
      passive = c.m("block"),
      avg =
        (1 - t) * passive +
        t *
          Math.min(
            B.enemyAttack,
            (passive * c.n("active_pct_effectiveness")) / 100,
          );
    c.add("blockHits", avg * B.hits, avg, B.hits);
    if (all - avg * B.hits >= c.n("damage_cleanse")) cleanse(c, true);
  },
  tidehunter_leviathans_catch: (c) => {
    pool(c);
    kill(c);
  },
  tiny_grow: (c) => {
    armor(c);
    steady(c);
  },
  tiny_insurmountable: (c) => {
    status(c);
    steady(c);
  },
  treant_leech_seed: (c) => {
    heal(
      c,
      c.n("healing_pulse_count") *
        (c.n("flat_heal") + (dealt * c.m("leech")) / 100),
    );
    c.area("radius");
    c.factor("onHit", 0.85);
  },
  treant_living_armor: (c) => {
    regen(c, secs(c));
    const first = c.n("damage_block_base"),
      loss = c.n("damage_block_loss");
    let total = 0;
    for (let i = 0; i < B.hits + 1; i++)
      total += clamp(first - loss * i, i < B.hits ? B.enemyAttack : magic);
    block(c, total);
    ally(c);
  },
  troll_warlord_battle_trance: (c) => {
    survive(c, c.n("trance_duration"));
    leech(c);
    cleanse(c);
    if (c.has("status")) status(c);
    else slow(c);
    c.factor("moveAttack", 0.75);
  },
  troll_warlord_switch_stance: (c) => {
    armor(c);
    steady(c);
  },
  tusk_drinking_buddies: (c) => {
    armor(c, c.n("buff_duration"));
    c.factor("party", 1.3, 2);
    c.factor("prerequisite", 0.9);
  },
  undying_bite: (c) => {
    heal(c);
    c.factor("onHit", 0.85);
  },
  undying_ceaseless_dirge: (c) => {
    revive(c);
    c.factor("anchored", 0.65);
  },
  undying_soul_rip: (c) => {
    heal(c);
    ally(c);
    c.factor("unitShared", 0.8);
  },
  ursa_enrage: (c) => {
    reduce(c, secs(c));
    status(c);
    cleanse(c, true);
  },
  ursa_overpower: (c) => slow(c, c.n("AbilityDuration")),
  vengefulspirit_nether_swap: (c) => {
    barrier(c, c.m("shield"), c.n("damage_reduction_duration"));
    c.factor("party", 1.3, 2);
    c.factor("unitTarget", 0.85);
  },
  viper_corrosive_skin: (c) => {
    resist(c);
    steady(c);
  },
  visage_gravekeepers_cloak: (c) => {
    let avg = 0;
    for (let i = 0; i < B.hits + 1; i++)
      avg +=
        clamp(
          (c.n("max_layers") - i) * c.n("damage_reduction"),
          c.m("reduction"),
        ) /
        (B.hits + 1);
    c.add("reductionPerHit", (all * avg) / 100, avg);
    steady(c);
  },
  visage_summon_familiars_stone_form: (c) => {
    immune(c);
    regen(c, active(c));
    delay(c, c.n("stun_delay"));
    c.factor("nonHero", 0.45);
    c.factor("inactiveSave", 0.8);
  },
  void_spirit_intrinsic_edge: (c) => {
    regen(c);
    steady(c);
  },
  void_spirit_resonant_pulse: (c) => {
    barrier(
      c,
      c.n("base_absorb_amount") + c.m("shield"),
      c.m("barrierTime"),
      "physicalBarrier",
    );
    c.factor("unitTarget", 0.85);
  },
  warlock_shadow_word: (c) => {
    regen(c, secs(c));
    c.area("spell_aoe");
    ally(c);
  },
  weaver_time_lapse: (c) => {
    heal(c);
    cleanse(c, true);
    c.factor("timed", 0.85);
  },
  weaver_time_lapse_ally: (c) => {
    heal(c);
    cleanse(c, true);
    ally(c);
    linked(c, "weaver_time_lapse");
    c.factor("timed", 0.85);
  },
  windrunner_windrun: (c) => evade(c, c.n("AbilityDuration")),
  winter_wyvern_cold_embrace: (c) => {
    physical(c, secs(c));
    regen(c, secs(c), c.m("regen") + (B.maxHp * c.n("heal_percentage")) / 100);
    ally(c);
    c.factor("inactiveSave", 0.75);
  },
  wisp_equilibrium: (c) => {
    amp(c);
    steady(c);
  },
  wisp_overcharge: (c) => {
    regen(c, secs(c), (B.maxHp * c.m("regenPct")) / 100);
    c.factor("party", 1.2, 2);
  },
  wisp_tether: (c) => {
    regen(c);
    ally(c);
    exposed(c);
  },
  witch_doctor_voodoo_restoration: (c) => {
    regen(c, B.window, c.m("heal"));
    c.area("radius");
    c.use = {
      interval: 0,
      mana: add("AbilityManaCost", mul(B.window, "mana_per_second")),
      cost: "upkeep",
      recovery: "continuous",
    };
    exposed(c);
  },
  beastmaster_drums_of_slom: (c) => {
    heal(c);
    c.factor("onHit", 0.85);
  },
  furion_teleportation: (c) => {
    barrier(c, c.m("shield"), c.n("buff_duration"));
    delay(c, c.n("AbilityCastPoint"));
  },
  hoodwink_scurry: (c) => {
    evade(c, secs(c));
    c.factor("location", 0.75);
  },
  lycan_wolf_bite: (c) => {
    leech(c);
    c.factor("party", 1.3, 2);
    exposed(c);
  },
};
