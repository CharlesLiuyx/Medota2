import { B } from "@/domain/ability-purpose/benchmark";
import { rank, other, type Expr } from "../formula";
import {
  type Context,
  type Rule,
  type Rules,
  unavailable,
  constant,
} from "./common";

// A few timely seconds matter more than another minute of stale vision.
const time = (seconds: number) => (15 * seconds) / (15 + seconds);
const quality = {
  seen: 1,
  vision: 1,
  clearSight: 1.18,
  reveal: 1.2,
  trueSight: 1.45,
  blind: 1.1,
  hide: 1,
  hidden: 1.05,
  disguise: 0.7,
  undetected: 1.7,
};
function mark(key: keyof typeof quality, duration?: Expr): Rule {
  return (c) => {
    const t = duration === undefined ? c.m("sightTime") : c.n(duration);
    if (t <= 0) throw unavailable;
    c.add(key, time(t) * quality[key], t);
  };
}
function visionArea(c: Context, r: number) {
  if (r <= 0) throw unavailable;
  c.factor("visionArea", 0.6 + (0.8 * r * r) / (r * r + 400 * 400), r);
}
function zone(key: keyof typeof quality, duration?: Expr): Rule {
  return (c) => {
    mark(key, duration)(c);
    visionArea(c, c.m("sight"));
  };
}
function fadeFactor(c: Context, fade: number) {
  c.factor("fade", 1 - (0.45 * fade) / (1 + fade), fade);
}
function cloak(
  key: "hide" | "hidden" | "undetected" | "disguise",
  fade?: Expr,
): Rule {
  return (c) => {
    const t = c.m("stealth");
    c.add(key, time(t) * quality[key], t);
    if (fade !== undefined) fadeFactor(c, c.n(fade));
  };
}
function bonus(c: Context, t: number) {
  const r = c.m("sightBonus");
  c.add("visionGain", (time(t) * 1.5 * r) / (r + 400), r, t);
}

export const intel: Rules = {
  bex_eldritch_grasp: (c) => {
    mark("reveal")(c);
    c.area("tentacle_range");
    c.factor("maintain", 0.82);
  },
  bloodseeker_thirst: (c) => {
    mark("trueSight")(c);
    c.use = constant;
    c.factor("conditionalHp", 0.68);
    c.factor("global", 1.3);
  },
  bounty_hunter_track: (c) => {
    mark("trueSight")(c);
    c.add("data", 1, 1);
  },
  bounty_hunter_wind_walk: cloak("hide", "fade_time"),
  bounty_hunter_wind_walk_ally: (c) => {
    cloak("hide", "fade_time")(c);
    c.factor("ally", 1.1);
  },
  broodmother_sticky_snare: (c) => {
    mark("reveal")(c);
    c.area("width", 0.38, 1, "path");
    c.factor("prerequisite", 0.72);
  },
  clinkz_wind_walk: cloak("hide", "fade_time"),
  dawnbreaker_break_of_dawn: (c) => {
    bonus(c, 30);
    c.use = constant;
    c.factor("day", 0.6);
  },
  disruptor_thunder_strike: mark("seen"),
  drow_ranger_glacier: (c) => {
    mark("clearSight")(c);
    c.factor("location", 0.78);
  },
  drow_ranger_wave_of_silence: (c) => {
    mark("reveal")(c);
    c.factor("steered", 0.85);
  },
  faceless_void_chronosphere: zone("reveal"),
  furion_sprout: zone("vision"),
  hoodwink_bushwhack: (c) => {
    mark("blind")(c);
    c.area("trap_radius");
    c.factor("location", 0.72);
  },
  hoodwink_decoy: cloak("hide"),
  invoker_ghost_walk: cloak("hide"),
  keeper_of_the_light_bright_speed: (c) => {
    zone("vision")(c);
    c.factor("mobileVision", 1.15);
    c.use = {
      interval: c.n("movement_per_vision") / B.speed,
      recovery: "trigger",
      mana: 0,
      cost: "passive",
    };
  },
  keeper_of_the_light_illuminate: (c) => {
    zone("vision", "vision_duration")(c);
    c.factor("mobileVision", 1.3);
    c.factor("channel", 0.82, c.n("max_channel_time"));
  },
  kez_ravens_veil: (c) => {
    cloak("hide")(c);
    const blind = c.n("blind_duration");
    c.add("blind", time(blind) * 0.7, blind);
  },
  life_stealer_infest: (c) => {
    cloak("hidden")(c);
    c.factor("prerequisite", 0.85);
  },
  luna_lunar_blessing: (c) => {
    bonus(c, 30);
    c.use = constant;
    c.factor("night", 0.8);
  },
  lycan_pack_hunter: (c) => {
    mark("reveal")(c);
    c.factor("onHit", 0.9);
  },
  lycan_shapeshift: (c) => {
    bonus(c, c.n("duration"));
    c.factor("night", 0.8);
  },
  lycan_summon_wolves: (c) => {
    cloak("hide")(c);
    c.factor("scout", 0.55);
    c.factor("party", 1.2, c.n("wolf_count"));
  },
  medusa_gorgon_grasp: (c) => {
    mark("reveal")(c);
    c.factor("steered", 0.8);
    c.area("radius");
  },
  mirana_invis: (c) => {
    cloak("hide", "fade_delay")(c);
    c.factor("party", 1.8, 5);
    c.factor("stealthRepeat", 1.15);
  },
  monkey_king_mischief: cloak("disguise"),
  monkey_king_transfiguration: (c) => {
    cloak("disguise")(c);
    c.factor("linkCast", 0.75);
    c.wait = c.n(other("monkey_king_wukongs_command", "AbilityCooldown"));
  },
  monkey_king_wukongs_command: cloak("disguise"),
  night_stalker_darkness: mark("clearSight"),
  nyx_assassin_burrow: (c) => {
    cloak("hide")(c);
    c.factor("stationary", 0.68);
  },
  nyx_assassin_vendetta: cloak("hide"),
  oracle_prognosticate: (c) => {
    c.add("data", 4 * c.m("observations"), c.m("observations"));
    c.use = constant;
  },
  phantom_assassin_blur: (c) => {
    cloak("hidden")(c);
    c.factor("location", 0.8);
  },
  pugna_life_drain: (c) => {
    mark("seen")(c);
    c.factor("channel", 0.72, c.m("sightTime"));
  },
  rattletrap_jetpack: mark("clearSight"),
  rattletrap_rocket_flare: (c) => {
    mark("vision")(c);
    visionArea(c, c.n("radius"));
    c.factor("remote", 1.35);
  },
  riki_backstab: (c) => {
    const fade = c.m("fade");
    c.wait = fade;
    c.add("hide", time(15), 15);
    fadeFactor(c, fade);
    c.factor("stealthRepeat", 1.15);
  },
  ringmaster_spotlight: (c) => {
    mark("reveal")(c);
    c.area("radius");
    c.factor("maintain", 0.78);
  },
  sandking_sand_storm: (c) => {
    cloak("hide", "fade_delay")(c);
    c.factor("hiddenSetting", 0.72);
  },
  shadow_shaman_fowl_play: (c) => {
    cloak("disguise")(c);
    c.factor("conditionalHp", 0.7);
  },
  silencer_last_word: mark("seen"),
  slardar_amplify_damage: mark("trueSight"),
  slark_depth_shroud: (c) => {
    cloak("undetected")(c);
    c.area("radius");
    c.factor("hiddenSetting", 0.84);
  },
  slark_shadow_dance: cloak("undetected"),
  sniper_shrapnel: zone("vision"),
  sniper_take_aim: (c) => {
    bonus(c, c.n("duration"));
    c.factor("direction", 0.6);
  },
  templar_assassin_meld: (c) => {
    cloak("hide")(c);
    c.factor("stationary", 0.68);
  },
  templar_assassin_psionic_trap: (c) => {
    const delay = c.m("fade");
    c.add("vision", time(15), 15);
    c.factor("visibleTrap", 1 - (0.3 * delay) / (delay + 1), delay);
    c.factor("prerequisite", 0.83);
  },
  treant_eyes_in_the_forest: (c) => {
    zone("clearSight", "duration")(c);
    c.factor("location", 0.8);
  },
  treant_natures_guise: (c) => {
    cloak("hide")(c);
    c.factor("location", 0.7);
    c.use = { cost: "cast" };
  },
  vengefulspirit_wave_of_terror: (c) => {
    mark("vision")(c);
    visionArea(c, c.n("vision_aoe"));
    c.factor("mobileVision", 1.25);
  },
  weaver_shukuchi: cloak("hide", "fade_time"),
  witch_doctor_voodoo_switcheroo: cloak("hidden"),
  zuus_heavenly_jump: zone("vision"),
  zuus_lightning_bolt: zone("trueSight"),
  zuus_thundergods_wrath: (c) => {
    zone("trueSight", rank("sight_duration"))(c);
    c.factor("party", 1.8, 5);
  },
  furion_curse_of_the_forest: (c) => {
    mark("reveal")(c);
    c.area("range");
  },
};
