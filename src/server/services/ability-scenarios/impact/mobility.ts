import { B } from "@/domain/ability-purpose/benchmark";
import { add, other } from "../formula";
import {
  constant,
  everySpell,
  clamp,
  unavailable,
  type Context,
  type Rules,
} from "./common";

// Compare one use during five seconds of travel. 2,400 is a single shared
// route for relocations without a local range; local dashes use their range.
// Free pathing is valued as detour time saved on that same route.
const route = 2400,
  cap = 550;
const time = (c: Context) => (c.has("hasteTime") ? c.m("hasteTime") : B.window);
const duration = (c: Context) => c.n("duration");
function walk(c: Context, v: number, t = time(c)) {
  const s = clamp(t, B.window);
  c.add("walk", s * v, v, s);
}
function pct(c: Context, t = time(c), p = c.m("speedPct")) {
  const s = clamp(t, B.window);
  const speed = (B.speed * p) / 100;
  const actual =
    c.owner === "bloodseeker_thirst" ? speed : Math.min(speed, cap - B.speed);
  c.add("walkPct", s * actual, p, s);
  if (actual < speed) c.factor("movementCap", 1, cap, B.speed);
}
function full(c: Context, t = time(c), v = c.m("moveSpeed")) {
  walk(c, Math.max(0, v - B.speed), t);
  c.factor("movementCap", 1, v, B.speed);
}
function path(
  c: Context,
  key: "phase" | "flight" | "trees" | "crossing",
  t = time(c),
) {
  const detour = { phase: 0.3, flight: 1.2, trees: 0.65, crossing: 0.5 };
  const s = clamp(t, B.window);
  c.add(key, (B.speed * detour[key] * s) / B.window, s);
}
function wait(
  c: Context,
  seconds: number,
  key: "windup" | "travel" | "channel" = "windup",
) {
  if (seconds < 0 || !Number.isFinite(seconds)) throw unavailable;
  if (seconds > 0)
    c.factor(key, 1 / (1 + seconds / (key === "travel" ? 4 : 3)), seconds);
}
function move(c: Context, d = c.m("distance"), seconds = 0) {
  c.add("move", d, d);
  wait(c, seconds, "travel");
}
function dash(c: Context, v = c.m("travelSpeed"), d = c.m("distance")) {
  if (v <= 0) throw unavailable;
  move(c, d, d / v);
}
function warp(c: Context) {
  c.add("route", route, route);
  wait(c, c.m("warp"), "channel");
}
function point(c: Context) {
  wait(c, c.n("AbilityCastPoint"));
}
function unit(c: Context) {
  c.factor("landingTarget", 0.85);
}
function ally(c: Context) {
  c.factor("ally", 1.12);
}
function carry(c: Context) {
  c.factor("transit", 1.25);
}
function back(c: Context) {
  c.factor("returnPoint", 0.68);
}
function terrain(c: Context) {
  c.factor("location", 0.72);
}
function both(c: Context) {
  c.factor("party", 1.3, 2);
}
function steady(c: Context) {
  c.use = constant;
}
function flat(c: Context) {
  walk(c, c.m("speed"));
}
function pctAlways(c: Context) {
  pct(c);
  steady(c);
}
function linked(c: Context, parent: string, includeOwn = false) {
  const mana = other(parent, "AbilityManaCost");
  c.use = {
    interval: other(parent, "AbilityCooldown"),
    recovery: "linked",
    cost: "linked",
    mana: includeOwn ? add("AbilityManaCost", mana) : mana,
  };
  c.factor("linkCast", 0.9);
}
function phased(c: Context, t = time(c)) {
  pct(c, t);
  path(c, "phase", t);
}
function flying(c: Context, t = duration(c)) {
  pct(c, t);
  path(c, "flight", t);
}
export const mobility: Rules = {
  abaddon_death_coil: (c) => {
    pct(c);
    ally(c);
    point(c);
  },
  abyssal_underlord_dark_portal: (c) => {
    warp(c);
    c.factor("party", 1.6, 5);
    c.factor("interrupt", 0.85);
  },
  abyssal_underlord_raid_boss: (c) => {
    pct(c, c.n("buff_duration"));
    c.wait = B.deathPeriod;
    c.factor("prerequisite", 0.75);
  },
  alchemist_berserk_potion: (c) => {
    walk(c, c.m("speed"), duration(c));
    ally(c);
    point(c);
  },
  alchemist_chemical_rage: flat,
  antimage_blink: (c) => {
    move(c);
    point(c);
  },
  axe_culling_blade: (c) => {
    pct(c);
    c.area("speed_aoe");
    c.factor("kill", 0.6);
  },
  batrider_firefly: (c) => flying(c),
  bex_howling_mass: (c) => {
    full(c, duration(c));
    path(c, "flight", duration(c));
    point(c);
    c.factor("turning", 0.8);
  },
  bloodseeker_thirst: (c) => {
    pctAlways(c);
    c.factor("conditionalHp", 0.85);
  },
  bounty_hunter_wind_walk: (c) => phased(c),
  bounty_hunter_wind_walk_ally: (c) => {
    phased(c, c.n(other("bounty_hunter_wind_walk", "duration")));
    ally(c);
  },
  brewmaster_liquid_courage: (c) => {
    const active = c.field("trigger_duration");
    pct(
      c,
      active ? c.n("trigger_duration") : B.window,
      (c.m("speedPct") + c.n("min_speed")) / 2,
    );
    c.wait = B.window;
    c.factor(active ? "onDamage" : "conditionalHp", active ? 0.8 : 0.65);
  },
  bristleback_warpath: (c) => {
    const n = Math.min(B.hits, c.n("max_stacks"));
    pct(c, c.n("stack_duration"), n * c.m("speedPct"));
    c.factor("skillGroup", 0.85, n);
    c.use = everySpell;
  },
  broodmother_spin_web: (c) => {
    flying(c, B.window);
    terrain(c);
  },
  centaur_horsepower: (c) => {
    flat(c);
    steady(c);
  },
  centaur_mount: (c) => {
    move(c);
    wait(c, c.n("air_duration"));
    c.factor("limit", 0.8);
  },
  centaur_stampede: (c) => {
    full(c, time(c), cap);
    path(c, "phase");
    c.factor("party", 1.6, 5);
  },
  centaur_work_horse: (c) => {
    full(c, time(c), cap);
    path(c, "phase");
    carry(c);
  },
  chaos_knight_armageddon: (c) => {
    const a = c.n("speed_per_second"),
      max = c.m("speed"),
      t = Math.min(B.window, max / a);
    walk(c, Math.min(max, a * t) * (1 - t / (2 * B.window)));
    c.factor("movementTrigger", 0.8);
    const d = c.n("jump_distance");
    c.add("chargeDistance", 0.5 * d, d);
  },
  chaos_knight_reality_rift: (c) => {
    move(c, Math.max(0, c.n("AbilityCastRange") - c.m("distance")));
    unit(c);
    point(c);
  },
  chen_holy_persuasion: (c) => {
    if (c.has("warp")) warp(c);
    else flat(c);
    c.factor("nonHero", 0.45);
  },
  chen_zealot: (c) => {
    flat(c);
    steady(c);
    c.factor("nonHero", 0.45);
  },
  clinkz_wind_walk: (c) => phased(c, duration(c)),
  crystal_maiden_crystal_clone: (c) => {
    move(c);
    c.factor("reverse", 0.8);
  },
  dark_seer_surge: (c) => {
    full(c);
    path(c, "phase");
    ally(c);
    point(c);
    c.factor("moveGrip", 1.1);
  },
  dawnbreaker_converge: (c) => {
    move(c);
    linked(c, "dawnbreaker_celestial_hammer");
    c.factor("anchored", 0.8);
  },
  dawnbreaker_solar_guardian: (c) => {
    warp(c);
    unit(c);
    c.factor("interrupt", 0.85);
  },
  dazzle_through_the_realm: (c) => {
    move(c);
    linked(c, "dazzle_nothl_projection");
    c.factor("anchored", 0.8);
  },
  death_prophet_witchcraft: pctAlways,
  doom_bringer_scorched_earth: pct,
  dragon_knight_elder_dragon_form: flat,
  drow_ranger_glacier: (c) => {
    path(c, "crossing", c.m("traversal"));
    terrain(c);
  },
  earth_spirit_boulder_smash: (c) => {
    dash(c, c.n("speed"));
    ally(c);
    c.factor("limit", 0.8);
  },
  earth_spirit_geomagnetic_grip: (c) => {
    dash(c);
    ally(c);
    c.factor("anchored", 0.8);
  },
  earth_spirit_rolling_boulder: (c) => {
    dash(c, c.n("speed"));
    wait(c, c.n("delay"));
    c.factor("steered", 0.9);
  },
  elder_titan_ancestral_spirit: (c) => {
    pct(c, c.n("buff_duration"));
    c.factor("prerequisite", 0.75);
  },
  ember_spirit_fire_remnant: (c) =>
    dash(c, c.m("travelSpeed"), Math.min(B.travel, c.n("AbilityCastRange"))),
  ember_spirit_sleight_of_fist: (c) => {
    move(c);
    c.factor("mustReturn", 0.35);
    unit(c);
  },
  enchantress_bunny_hop: (c) => {
    move(c, c.m("distance"), c.n("hop_duration"));
    c.factor("reverse", 0.8);
  },
  faceless_void_time_walk: (c) => dash(c, c.n("speed")),
  faceless_void_time_walk_reverse: (c) => {
    dash(c, c.n("speed"));
    back(c);
    linked(c, "faceless_void_time_walk");
  },
  furion_teleportation: (c) => {
    warp(c);
    c.factor("interrupt", 0.85);
  },
  grimstroke_spirit_walk: (c) => {
    pct(c);
    ally(c);
    point(c);
  },
  gyrocopter_afterburner: (c) => {
    walk(c, B.hits * c.n("bonus_movement_speed_per_hit"));
    c.wait = B.window;
    c.factor("onHit", 0.85);
  },
  hoodwink_decoy: (c) => pct(c, duration(c)),
  hoodwink_scurry: (c) => {
    pct(c);
    path(c, "trees");
  },
  huskar_life_break: (c) => {
    dash(c);
    unit(c);
    point(c);
  },
  invoker_wex: (c) => {
    pctAlways(c);
    c.factor("prerequisite", 0.9);
  },
  juggernaut_bladeform: (c) => {
    pctAlways(c);
    c.factor("rest", 0.72);
  },
  keeper_of_the_light_bright_speed: (c) => {
    flat(c);
    steady(c);
  },
  keeper_of_the_light_spirit_form: (c) =>
    walk(
      c,
      (Math.floor(
        B.int /
          c.n(
            other("keeper_of_the_light_bright_speed", "intelligence_per_speed"),
          ),
      ) *
        c.n("movement_speed")) /
        100,
    ),
  kez_falcon_rush: (c) => {
    dash(c, c.n("rush_speed"));
    path(c, "phase", duration(c));
    c.factor("moveAttack", 0.72);
  },
  kez_grappling_claw: (c) => {
    dash(c);
    wait(c, c.m("distance") / c.n("projectile_speed"));
    unit(c);
  },
  kez_ravens_veil: (c) => pct(c, c.n("buff_duration")),
  kunkka_admirals_rum: (c) => {
    pct(c);
    c.factor("conditionalHp", 0.65);
  },
  kunkka_x_marks_the_spot: (c) => {
    if (c.has("distance")) {
      move(c);
      back(c);
      ally(c);
    } else flat(c);
  },
  largo_song_double_time: (c) => {
    pct(c, c.n("movement_burst_duration"));
    c.area("radius");
    c.factor("maintain", 0.85);
  },
  legion_commander_press_the_attack: (c) => {
    pct(c);
    ally(c);
    point(c);
  },
  life_stealer_rage: pct,
  lina_fiery_soul: (c) => {
    pct(c, c.n("fiery_soul_stack_duration"));
    c.factor("ramp", 0.82);
    c.use = everySpell;
  },
  lina_flame_cloak: (c) => path(c, "flight", c.m("traversal")),
  lion_finger_of_death: flat,
  lion_mana_drain: (c) => {
    pct(c, duration(c), (c.m("speedPct") * c.n("ally_pct")) / 100);
    ally(c);
    c.factor("channel", 0.75, c.n("AbilityChannelTime"));
  },
  lone_druid_spirit_bear_fetch: (c) => {
    move(c);
    wait(c, c.m("distance") / B.speed, "travel");
    c.factor("limit", 0.75);
  },
  lone_druid_spirit_link: (c) => {
    flat(c);
    steady(c);
    c.factor("prerequisite", 0.9);
  },
  lycan_shapeshift: (c) => {
    full(c);
    c.factor("moveGrip", 1.1);
  },
  magnataur_skewer: (c) => dash(c, c.n("skewer_speed")),
  marci_companion_run: (c) => {
    dash(c, c.n("move_speed"), c.n("max_jump_distance"));
    pct(c, c.n("ally_buff_duration"));
    unit(c);
    wait(c, c.n("max_lob_travel_time"), "travel");
  },
  marci_grapple: (c) => {
    move(c, c.m("distance"), c.n("air_duration"));
    c.factor("reverse", 0.8);
  },
  marci_special_delivery: (c) => {
    move(c);
    c.factor("nonHero", 0.45);
  },
  meepo_fling_release: (c) => {
    move(c);
    c.factor("limit", 0.75);
  },
  meepo_geomancy: (c) => {
    pctAlways(c);
    terrain(c);
  },
  meepo_poof: (c) => {
    warp(c);
    c.factor("anchored", 0.65);
    c.factor("interrupt", 0.85);
  },
  mirana_leap: (c) => {
    dash(c, c.n("leap_speed"));
    pct(c);
  },
  monkey_king_primal_spring: (c) => {
    dash(c, c.n(other("monkey_king_tree_dance", "spring_leap_speed")));
    wait(c, c.n("AbilityChannelTime"), "channel");
    terrain(c);
  },
  monkey_king_transfiguration: (c) => {
    move(c);
    linked(c, "monkey_king_wukongs_command");
    terrain(c);
  },
  monkey_king_tree_dance: (c) => {
    dash(c, c.n("leap_speed"));
    terrain(c);
    c.wait = c.n("jump_damage_cooldown");
  },
  morphling_ebb_and_flow: (c) => {
    walk(c, (B.agi * c.m("speedPct")) / 100);
    steady(c);
  },
  morphling_waveform: (c) => dash(c),
  muerta_pierce_the_veil: (c) => path(c, "phase", c.m("traversal")),
  necrolyte_death_seeker: (c) => {
    move(c);
    unit(c);
    point(c);
  },
  nevermore_frenzy: pct,
  night_stalker_darkness: (c) => path(c, "flight", c.m("traversal")),
  night_stalker_hunter_in_the_night: (c) => {
    pctAlways(c);
    c.factor("night", 0.6);
  },
  nyx_assassin_scarab_metabolism: (c) => {
    flat(c);
    steady(c);
    c.factor("rest", 0.72);
  },
  nyx_assassin_vendetta: pct,
  ogre_magi_bloodlust: (c) => {
    pct(c);
    ally(c);
    point(c);
  },
  pangolier_gyroshell: (c) => {
    full(c);
    path(c, "trees");
    point(c);
    c.factor("turning", 0.75);
  },
  pangolier_shield_crash: (c) => move(c, c.m("distance"), c.n("jump_duration")),
  pangolier_swashbuckle: (c) => {
    dash(c, c.n("dash_speed"));
    point(c);
  },
  phantom_assassin_blur: pct,
  phantom_assassin_phantom_strike: (c) => {
    move(c);
    unit(c);
    point(c);
  },
  phantom_lancer_doppelwalk: (c) => {
    move(c);
    wait(c, c.n("delay"));
    c.factor("landing", 0.8);
  },
  phantom_lancer_phantom_edge: (c) => {
    dash(c, B.speed + c.n("bonus_speed"));
    c.factor("moveAttack", 0.72);
  },
  phoenix_icarus_dive: (c) => {
    move(c, c.m("distance"), c.n("dive_duration") / 2);
    c.factor("turning", 0.8);
  },
  primal_beast_onslaught: (c) => {
    dash(c, c.n("charge_speed"));
    wait(c, c.n("max_charge_time"));
    c.factor("turning", 0.8);
  },
  puck_ethereal_jaunt: (c) => {
    dash(c, c.n(other("puck_illusory_orb", "orb_speed")));
    linked(c, "puck_illusory_orb");
  },
  puck_waning_rift: (c) => {
    move(c);
    point(c);
  },
  pudge_meat_hook: (c) => {
    dash(c, c.n("hook_speed"));
    c.factor("steered", 0.7);
    c.factor("anchored", 0.8);
  },
  queenofpain_blink: (c) => {
    move(c);
    point(c);
  },
  rattletrap_hookshot: (c) => {
    dash(c);
    unit(c);
    c.factor("steered", 0.68);
  },
  rattletrap_jetpack: (c) => {
    flying(c);
    c.factor("turning", 0.75);
  },
  razor_unstable_current: pctAlways,
  riki_blink_strike: (c) => {
    move(c);
    unit(c);
    point(c);
  },
  ringmaster_summon_unicycle: (c) => {
    full(c, c.n("mount_duration"));
    point(c);
    c.factor("riding", 0.7);
  },
  ringmaster_the_box: (c) => {
    const t = c.n("invis_duration");
    pct(c, t, c.n("move_speed"));
    path(c, "phase", t);
    ally(c);
    c.factor("limit", 0.75);
    point(c);
  },
  ringmaster_whoopee_cushion: (c) => dash(c, c.n("leap_speed")),
  sandking_burrowstrike: (c) =>
    dash(c, c.n("burrow_speed"), c.n("AbilityCastRange")),
  shredder_timber_chain: (c) => {
    dash(c);
    terrain(c);
    c.factor("steered", 0.85);
  },
  skeleton_king_vampiric_spirit: (c) => {
    flying(c);
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.6);
  },
  slardar_seaborn_sentinel: (c) => {
    pctAlways(c);
    terrain(c);
  },
  slardar_sprint: (c) => phased(c),
  slark_pounce: (c) => {
    dash(c, c.n("pounce_speed"));
    c.factor("turning", 0.9);
  },
  slark_saltwater_shiv: (c) => {
    flat(c);
    unit(c);
  },
  slark_shadow_dance: (c) => {
    pct(c, duration(c));
    wait(c, c.n("activation_delay"));
    c.factor("prerequisite", 0.9);
  },
  snapfire_firesnap_cookie: (c) => {
    move(c, c.m("distance"), c.n("jump_duration"));
    ally(c);
    c.factor("turning", 0.8);
  },
  snapfire_gobble_up: (c) => {
    dash(c, c.n(other("snapfire_spit_creep", "projectile_speed")));
    c.factor("prerequisite", 0.8);
  },
  snapfire_spit_creep: (c) => {
    dash(c, c.n("projectile_speed"));
    c.factor("prerequisite", 0.8);
  },
  sniper_concussive_grenade: (c) => {
    move(c, c.m("distance"), c.n("knockback_duration"));
    c.factor("reverse", 0.8);
  },
  spectre_reality: (c) => {
    move(c, route, c.n("travel_time"));
    linked(c, "spectre_shadow_step", true);
    unit(c);
  },
  spectre_spectral_dagger: (c) => {
    flying(c, c.n("dagger_path_duration"));
    c.factor("anchored", 0.8);
  },
  spirit_breaker_bull_rush: (c) => {
    pct(c, c.n("hero_duration"));
    c.factor("prerequisite", 0.8);
    c.use = everySpell;
  },
  spirit_breaker_bulldoze: pct,
  spirit_breaker_charge_of_darkness: (c) => {
    const a = (B.speed * c.m("speedPct")) / 100,
      v = c.n("movement_speed"),
      r = c.n("windup_time"),
      s = (route + (r * (v - a)) / 2) / (B.speed + v);
    walk(c, route / s - B.speed, s);
    path(c, "flight", s);
    c.factor("speedRamp", 1, r);
    unit(c);
    c.factor("interrupt", 0.8);
  },
  spirit_breaker_nether_strike: (c) => {
    move(c);
    unit(c);
    point(c);
  },
  storm_spirit_ball_lightning: (c) => dash(c, c.m("travelSpeed"), B.travel),
  sven_warcry: (c) => {
    pct(c);
    c.area("radius");
  },
  techies_reactive_tazer: pct,
  techies_suicide: (c) => {
    move(c, c.m("distance"), duration(c));
    point(c);
  },
  templar_assassin_trap_teleport: (c) => {
    warp(c);
    c.factor("anchored", 0.65);
    c.factor("interrupt", 0.85);
  },
  terrorblade_demon_zeal: (c) => {
    flat(c);
    const cost = (B.hp * c.n("health_cost_pct")) / 100;
    c.factor("unitHpCost", 1 - (0.2 * cost) / (cost + 150), cost);
    c.factor("limit", 0.85);
  },
  tinker_keen_teleport: (c) => {
    warp(c);
    c.factor("anchored", 0.65 + 0.1 * (c.data.level - 1));
    c.factor("interrupt", 0.85);
  },
  tiny_grow: (c) => {
    flat(c);
    steady(c);
  },
  tiny_toss: (c) => {
    move(c, c.m("distance"), duration(c));
    unit(c);
    c.factor("prerequisite", 0.75);
  },
  treant_natures_guise: (c) => {
    pctAlways(c);
    path(c, "trees");
    terrain(c);
  },
  troll_warlord_battle_trance: (c) => {
    pct(c);
    c.factor("moveAttack", 0.65);
  },
  troll_warlord_berserkers_rage: (c) => {
    flat(c);
    steady(c);
    c.factor("limit", 0.85);
  },
  tusk_drinking_buddies: (c) => {
    const d = clamp(B.travel, c.n("max_distance"));
    move(c, d / 2, c.n("pull_duration"));
    pct(c, c.n("buff_duration"));
    both(c);
    unit(c);
  },
  tusk_snowball: (c) => {
    dash(c);
    unit(c);
    carry(c);
    point(c);
  },
  undying_flesh_golem: flat,
  ursa_earthshock: (c) => move(c, c.m("distance"), c.n("hop_duration")),
  vengefulspirit_nether_swap: (c) => {
    move(c);
    unit(c);
    carry(c);
    point(c);
  },
  viper_nose_dive: (c) => dash(c, c.m("travelSpeed"), c.n("AbilityCastRange")),
  visage_grave_chill: (c) => {
    pct(c);
    unit(c);
  },
  visage_silent_as_the_grave: (c) => {
    flying(c, c.n("flight_duration"));
    c.factor("maintain", 0.85);
  },
  void_spirit_astral_step: (c) => move(c),
  void_spirit_dissimilate: (c) => {
    move(c);
    wait(c, c.n("phase_duration"));
    c.factor("landing", 0.85);
  },
  weaver_shukuchi: (c) => {
    full(c);
    path(c, "phase");
  },
  weaver_time_lapse: (c) => {
    move(c);
    back(c);
  },
  weaver_time_lapse_ally: (c) => {
    move(c);
    ally(c);
    back(c);
    linked(c, "weaver_time_lapse");
  },
  windrunner_tailwind: (c) => {
    const t = time(c),
      v = Math.min(
        (B.speed * c.m("speedPct")) / 100,
        c.m("moveSpeed") - B.speed,
      );
    walk(c, v, t);
    c.factor("windDown", 0.75);
    c.use = everySpell;
  },
  windrunner_windrun: pct,
  winter_wyvern_arctic_burn: (c) => path(c, "flight", c.m("traversal")),
  wisp_relocate: (c) => {
    c.add("route", route, route);
    wait(c, c.m("warp"));
    carry(c);
    c.factor("mustReturn", 0.7);
  },
  wisp_tether: (c) => {
    pct(c);
    both(c);
    unit(c);
    c.factor("maintain", 0.9);
  },
  zuus_heavenly_jump: (c) => {
    move(c, c.m("distance"), c.n("hop_duration"));
    c.factor("movementTrigger", 0.9);
  },
  leshrac_greater_lightning_storm: (c) => pct(c, duration(c)),
  meepo_megameepo_fling: (c) => {
    dash(c, c.n("fling_movespeed"));
    linked(c, "meepo_megameepo");
    c.factor("limit", 0.75);
  },
};
