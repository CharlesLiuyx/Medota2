import type { DamageAmount } from "@/domain/ability-purpose/ratings";
import { evaluate, hitSpan, type Expr } from "./ability-scenarios/formula";
import { damageWindow } from "./ability-scenarios/mitigation";

// One enemy hero, first cast, full contact. Do not infer a total from the
// largest number in an ability, the number of targets or a single-hit rank.
// Terms in one rule must be able to hit the SAME target. A rate is multiplied
// by its own duration, a hit by its count. For discrete delayed ticks the
// third operand is the interval, with no extra tick at t=0.
type Term =
  | string
  | readonly [amount: string, duration: string]
  | readonly [amount: string, count: { hits: string }]
  | readonly [amount: string, ratio: { percent: string }]
  | readonly [amount: string, duration: string, interval: string];
type Cast =
  | string
  | readonly Term[]
  | {
      terms: readonly Term[];
      condition?: string;
      /** Delivery window for a lump sum or a hit count. */
      span?: Expr;
    };

// Fixed spell damage only. Excludes attacks, allied or summoned units,
// other triggered spells and subsequent casts. Even a double-labelled KV
// parameter (damage per projectile and damage per second) contributes once.
const casts: Readonly<Record<string, Cast>> = {
  abaddon_death_coil: "damage_heal",
  alchemist_acid_spray: [["damage", "duration"]],
  alchemist_unstable_concoction: "max_damage",
  ancient_apparition_cold_feet: [["damage_per_second", "AbilityDuration"]],
  ancient_apparition_ice_blast: [
    "AbilityDamage",
    ["damage_per_second", "frostbite_duration"],
  ],
  ancient_apparition_ice_vortex: [["damage_per_second", "vortex_duration"]],
  arc_warden_flux: [["damage_per_second", "duration"]],
  arc_warden_spark_wraith: "spark_damage_base",
  axe_battle_hunger: [["damage_per_second", "duration"]],
  axe_culling_blade: "damage",
  bane_brain_sap: "brain_sap_damage",
  bane_enfeeble: [["enfeeble_tick_damage", "duration", "damage_tick_rate"]],
  batrider_firefly: [["damage_per_second", "duration"]],
  batrider_flamebreak: [
    "damage_impact",
    ["damage_per_second", "damage_duration"],
  ],
  batrider_sticky_napalm: {
    terms: ["application_damage"],
    condition: "只计施加一层燃油的伤害。",
  },
  beastmaster_primal_roar: "damage",
  bex_cosmic_horrors: {
    terms: ["impact_damage"],
    condition: "只计缠绕时的冲击，魔物攻击按召唤单位处理。",
  },
  bex_eldritch_grasp: ["pull_damage", ["damage_per_second", "duration"]],
  bex_engorge: "engorge_damage",
  bex_howling_mass: [["damage_per_second", "duration"]],
  bex_shriek: [["damage_per_second_tooltip", "AbilityChannelTime"]],
  bloodseeker_blood_bath: "damage",
  bounty_hunter_shuriken_toss: "bonus_damage",
  brewmaster_thunder_clap: "damage",
  bristleback_quill_spray: "quill_base_damage",
  broodmother_spawn_spiderlings: "damage",
  centaur_hoof_stomp: "stomp_damage",
  chen_penitence: "damage",
  crystal_maiden_crystal_nova: "nova_damage",
  crystal_maiden_frostbite: [["damage_per_second", "duration"]],
  dark_seer_ion_shell: [["damage_per_second", "duration"]],
  dark_seer_vacuum: "damage",
  dazzle_poison_touch: [["damage", "duration"]],
  dazzle_shadow_wave: {
    terms: ["damage"],
    condition: "只计一个治疗落点对目标造成的伤害。",
  },
  death_prophet_carrion_swarm: "damage",
  death_prophet_spirit_siphon: [["damage", "haunt_duration"]],
  disruptor_thunder_strike: {
    terms: [["strike_damage", { hits: "strikes" }]],
    span: hitSpan("strikes", "strike_interval"),
  },
  doom_bringer_doom: [["damage", "duration"]],
  doom_bringer_scorched_earth: [["damage_per_second", "duration"]],
  dragon_knight_breathe_fire: "damage",
  dragon_knight_dragon_tail: "damage",
  earth_spirit_boulder_smash: "rock_damage",
  earth_spirit_geomagnetic_grip: "rock_damage",
  earth_spirit_magnetize: [["damage_per_second", "damage_duration"]],
  earthshaker_echo_slam: "echo_slam_initial_damage",
  earthshaker_fissure: "fissure_damage",
  elder_titan_ancestral_spirit: "pass_damage",
  ember_spirit_flame_guard: [["damage_per_second", "duration"]],
  ember_spirit_searing_chains: [["damage_per_second", "duration"]],
  enigma_black_hole: [["damage", "duration"]],
  enigma_malefice: {
    terms: [["damage", { hits: "stun_instances" }]],
    span: hitSpan("stun_instances", "tick_rate"),
  },
  furion_sprout: "sprout_damage",
  furion_wrath_of_nature: "damage",
  grimstroke_dark_artistry: "damage",
  grimstroke_ink_creature: [
    "pop_damage",
    ["damage_per_second", "latch_duration"],
  ],
  grimstroke_spirit_walk: {
    terms: ["max_damage", ["tick_dps_tooltip", "buff_duration"]],
    condition: "目标全程接触墨须，并承受最大爆发伤害。",
  },
  gyrocopter_homing_missile: "hit_damage",
  gyrocopter_rocket_barrage: [
    ["rocket_damage", "barrage_duration", "rocket_interval"],
  ],
  hoodwink_bushwhack: { terms: ["total_damage"], span: "debuff_duration" },
  hoodwink_sharpshooter: "max_damage",
  huskar_inner_fire: "damage",
  jakiro_dual_breath: [["burn_damage", "AbilityDuration"]],
  jakiro_ice_path: "damage",
  jakiro_liquid_fire: [["damage", "AbilityDuration"]],
  jakiro_liquid_ice: "damage",
  jakiro_macropyre: [["damage", "duration"]],
  juggernaut_blade_fury: [["blade_fury_damage", "duration"]],
  keeper_of_the_light_illuminate: "total_damage",
  kez_talon_toss: "damage",
  kunkka_ghostship: "AbilityDamage",
  kunkka_torrent: { terms: ["torrent_damage"], span: "stun_duration" },
  largo_catchy_lick: "damage",
  largo_frogstomp: {
    terms: [["damage_per_stomp", { hits: "total_ticks" }]],
    span: hitSpan("total_ticks", "stomp_interval"),
  },
  legion_commander_overwhelming_odds: {
    terms: ["damage", "damage_per_hero"],
    condition: "范围内只有一名敌方英雄，计入一次英雄加成。",
  },
  leshrac_diabolic_edict: {
    span: "AbilityDuration",
    terms: [["damage", { hits: "num_explosions" }]],
    condition: "范围内只有一个目标，所有爆炸均命中该目标。",
  },
  leshrac_lightning_storm: "damage",
  leshrac_split_earth: "AbilityDamage",
  lich_chain_frost: "damage",
  lich_frost_nova: ["damage", "aoe_damage"],
  lich_frost_shield: [["damage", "duration", "interval"]],
  life_stealer_infest: "damage",
  lina_dragon_slave: "dragon_slave_damage",
  lina_laguna_blade: "damage",
  lina_light_strike_array: "light_strike_array_damage",
  lion_finger_of_death: "damage",
  lion_impale: "damage",
  luna_lucent_beam: "beam_damage",
  magnataur_reverse_polarity: "polarity_damage",
  magnataur_shockwave: "shock_damage",
  marci_companion_run: "impact_damage",
  marci_grapple: "impact_damage",
  mars_spear: "damage",
  medusa_gorgon_grasp: ["damage", ["damage_pers", "duration"]],
  medusa_mystic_snake: "snake_damage",
  meepo_poof: {
    terms: ["poof_damage", "poof_damage"],
    condition: "原地传送，离开与抵达各命中一次。",
  },
  mirana_starfall: {
    terms: [
      "damage",
      ["damage", { percent: "secondary_starfall_damage_percent" }],
    ],
    condition: "范围内只有一名敌方英雄，两颗流星都命中。",
  },
  monkey_king_primal_spring: "impact_damage",
  morphling_waveform: "AbilityDamage",
  muerta_dead_shot: "damage",
  necrolyte_death_pulse: "AbilityDamage",
  nevermore_shadowraze1: "shadowraze_damage",
  nevermore_shadowraze2: "shadowraze_damage",
  nevermore_shadowraze3: "shadowraze_damage",
  night_stalker_void: "damage",
  nyx_assassin_impale: "impale_damage",
  obsidian_destroyer_astral_imprisonment: "damage",
  ogre_magi_fireblast: "fireblast_damage",
  ogre_magi_ignite: [["burn_damage", "duration"]],
  omniknight_purification: "heal",
  oracle_fortunes_end: "damage",
  oracle_purifying_flames: "damage",
  pangolier_shield_crash: "damage",
  phantom_lancer_spirit_lance: "lance_damage",
  phoenix_icarus_dive: [["damage_per_second", "burn_duration"]],
  phoenix_supernova: [["damage_per_sec", "AbilityDuration"]],
  primal_beast_onslaught: "knockback_damage",
  puck_dream_coil: {
    terms: ["coil_initial_damage"],
    condition: "只计初次命中，目标保留缠绕。",
  },
  puck_illusory_orb: "damage",
  puck_waning_rift: "damage",
  pudge_meat_hook: "damage",
  pugna_life_drain: [["life_drain", "AbilityDuration"]],
  pugna_nether_blast: "blast_damage",
  queenofpain_scream_of_pain: "damage",
  queenofpain_shadow_strike: [
    "strike_damage",
    ["duration_damage", "duration", "damage_interval"],
  ],
  queenofpain_sonic_wave: "damage",
  rattletrap_battery_assault: {
    terms: [["damage", "duration", "interval"]],
    condition: "范围内只有一个目标，按完整间隔计入弹片命中次数。",
  },
  rattletrap_hookshot: "damage",
  rattletrap_rocket_flare: "damage",
  razor_eye_of_the_storm: {
    terms: [["damage", "duration", "strike_interval"]],
    condition: "范围内只有一个目标，按完整间隔计入打击次数。",
  },
  ringmaster_tame_the_beasts: "damage_max",
  ringmaster_wheel: {
    terms: [["aura_damage", "trap_duration"], "explosion_damage"],
    condition: "目标全程留在光环内，未触发提前倒计时，计入自动爆炸。",
  },
  rubick_fade_bolt: "damage",
  sandking_burrowstrike: "AbilityDamage",
  sandking_epicenter: {
    terms: [["epicenter_damage", { hits: "epicenter_pulses" }]],
    span: "AbilityDuration",
  },
  sandking_sand_storm: [["sand_storm_damage", "AbilityDuration"]],
  shadow_demon_demonic_purge: "purge_damage",
  shadow_demon_shadow_poison: {
    terms: ["hit_damage", "stack_damage"],
    condition: "命中后立即释放一层毒素。",
  },
  shadow_shaman_ether_shock: "damage",
  shadow_shaman_shackles: {
    terms: ["total_damage"],
    span: "AbilityChannelTime",
  },
  shredder_timber_chain: "damage",
  shredder_whirling_death: "whirling_damage",
  silencer_curse_of_the_silent: ["application_damage", ["damage", "duration"]],
  skeleton_king_hellfire_blast: [
    "damage",
    ["blast_dot_damage", "blast_dot_duration"],
  ],
  skywrath_mage_concussive_shot: "damage",
  skywrath_mage_mystic_flare: { terms: ["damage"], span: "duration" },
  slardar_slithereen_crush: "crush_damage",
  slark_dark_pact: { terms: ["total_damage"], span: "pulse_duration" },
  snapfire_firesnap_cookie: "impact_damage",
  snapfire_scatterblast: "damage",
  sniper_shrapnel: [["shrapnel_damage", "duration"]],
  spectre_spectral_dagger: "damage",
  spirit_breaker_nether_strike: {
    terms: ["damage"],
    condition: "只计技能自身的额外伤害，巨力重击单独结算。",
  },
  storm_spirit_static_remnant: "static_remnant_damage",
  sven_storm_bolt: "AbilityDamage",
  techies_land_mines: "damage",
  techies_reactive_tazer: "damage",
  techies_sticky_bomb: "damage",
  techies_suicide: "damage",
  templar_assassin_psionic_trap: {
    span: "trap_duration",
    terms: ["trap_bonus_damage"],
    condition: "单个陷阱充能完毕后引爆。",
  },
  tidehunter_gush: "gush_damage",
  tidehunter_ravage: "AbilityDamage",
  tinker_deploy_turrets: {
    terms: ["drop_damage"],
    condition: "只计一次落地撞击，炮塔后续攻击单独结算。",
  },
  tinker_laser: "laser_damage",
  tiny_avalanche: { terms: ["avalanche_damage"], span: "total_duration" },
  tiny_toss: "toss_damage",
  treant_natures_grasp: [["damage_per_second", "vines_duration"]],
  treant_overgrowth: [["damage", "duration"]],
  troll_warlord_whirling_axes_melee: "damage",
  troll_warlord_whirling_axes_ranged: "axe_damage",
  tusk_ice_shards: "shard_damage",
  tusk_snowball: "snowball_damage",
  undying_decay: "decay_damage",
  ursa_earthshock: "AbilityDamage",
  vengefulspirit_magic_missile: "magic_missile_damage",
  vengefulspirit_nether_swap: "damage",
  venomancer_snakebite: ["base_damage", ["tick_damage", "duration"]],
  venomancer_venomous_gale: [
    "strike_damage",
    ["tick_damage", "duration", "tick_interval"],
  ],
  viper_viper_strike: [["damage", "duration"]],
  visage_summon_familiars_stone_form: "stun_damage",
  void_spirit_aether_remnant: "impact_damage",
  void_spirit_astral_step: "pop_damage",
  void_spirit_dissimilate: "AbilityDamage",
  void_spirit_resonant_pulse: "damage",
  warlock_shadow_word: [["damage", "duration"]],
  weaver_shukuchi: "damage",
  windrunner_powershot: "powershot_damage",
  wisp_spirits: {
    span: hitSpan("spirit_amount", "spirit_spawn_time"),
    terms: [["hero_damage", { hits: "spirit_amount" }]],
    condition: "每个幽魂在生成时依次击中目标。",
  },
  winter_wyvern_splinter_blast: "damage",
  witch_doctor_paralyzing_cask: "base_damage",
  zuus_arc_lightning: "arc_damage",
  zuus_heavenly_jump: "damage",
  zuus_lightning_bolt: "damage",
  zuus_thundergods_wrath: "damage",
};

export type ReadNumber = (
  field: string,
  unit?: "percent",
) => number | undefined;

export function castDamage(
  owner: string,
  read: ReadNumber,
): DamageAmount | undefined {
  if (!Object.hasOwn(casts, owner)) return;
  const rule = casts[owner];
  const terms =
    typeof rule === "string" ? [rule] : "terms" in rule ? rule.terms : rule;
  let total = 0;
  let duration: number | undefined;
  const formula: string[] = [];
  for (const term of terms) {
    const [damage, multiplier, interval] =
      typeof term === "string" ? [term] : term;
    const amount = read(damage);
    if (amount === undefined || !Number.isFinite(amount) || amount < 0) return;
    if (!multiplier) {
      formula.push(String(amount));
      total += amount;
      continue;
    }
    if (typeof multiplier === "object" && "percent" in multiplier) {
      const ratio = read(multiplier.percent, "percent");
      if (ratio === undefined || !Number.isFinite(ratio) || ratio < 0) return;
      formula.push(`${amount} × ${ratio}%`);
      total += (amount * ratio) / 100;
      continue;
    }
    const factor = read(
      typeof multiplier === "string" ? multiplier : multiplier.hits,
    );
    if (
      !factor ||
      !Number.isFinite(factor) ||
      factor < 0 ||
      (typeof multiplier === "object" && !Number.isInteger(factor))
    )
      return;
    if (typeof multiplier === "string")
      duration = Math.max(duration ?? 0, factor);
    if (!interval) {
      formula.push(`${amount} × ${factor}`);
      total += amount * factor;
      continue;
    }
    const seconds = read(interval);
    if (!seconds || !Number.isFinite(seconds) || seconds < 0) return;
    const ticks = Math.floor(factor / seconds + 1e-9);
    formula.push(`${amount} × ⌊${factor} ÷ ${seconds}⌋`);
    total += amount * ticks;
  }
  if (total <= 0 || !Number.isFinite(total)) return;
  const spec = typeof rule === "object" && "terms" in rule ? rule : undefined;
  const span = spec?.span ?? duration ?? 1;
  return {
    total,
    formula: formula.join(" + "),
    ...(spec?.condition ? { condition: spec.condition } : {}),
    ...damageWindow(evaluate(span, (key) => read(key))),
  };
}
