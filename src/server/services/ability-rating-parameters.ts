import type { Measure, RatingAxis } from "@/domain/ability-purpose/ratings";
import type { PurposeRole } from "@/domain/ability-purpose/taxonomy";
import type {
  AbilityStat,
  AbilityStatPart,
} from "@/presentation/ability-table-columns";
import type { ReadNumber } from "./ability-damage";

// Only map effects whose unit and direction are known. In particular, do not
// substitute a spell's general duration, cast range or radius for the duration,
// travel distance or sight of one of its effects.
type Role = Exclude<PurposeRole, "damage">;
type Fields = Partial<Record<RatingAxis, string>>;
const specific: Record<Role, Readonly<Record<string, Fields>>> = {
  disable: {
    abaddon_death_coil: { slow: "movement_speed_pct", slowTime: "duration" },
    abaddon_withering_mist: { weakenTime: "duration" },
    ancient_apparition_bone_chill: { weakenTime: "str_reduction_duration" },
    ancient_apparition_ice_blast: { weakenTime: "frostbite_duration" },
    axe_berserkers_call: { lock: "duration" },
    bane_fiends_grip: { lock: "AbilityChannelTime" },
    bane_nightmare: { lock: "AbilityDuration" },
    batrider_flaming_lasso: { lock: "duration" },
    beastmaster_wild_axes: { amplify: "damage_amp", weakenTime: "duration" },
    bex_eldritch_grasp: { slowTime: "duration" },
    bex_engorge: { lock: "engorge_duration", push: "knockback_enemy_distance" },
    bex_madness: { lock: "debuff_duration" },
    dark_seer_vacuum: { lock: "duration" },
    dazzle_innate_weave: { armorLoss: "armor_change", weakenTime: "duration" },
    disruptor_electromagnetic_repulsion: { lock: "knockback_duration" },
    disruptor_kinetic_field: { blockTime: "duration" },
    disruptor_static_storm: { silence: "duration" },
    earthshaker_fissure: { blockTime: "fissure_duration" },
    elder_titan_echo_stomp: { lock: "sleep_duration" },
    enigma_black_hole: { lock: "duration" },
    faceless_void_chronosphere: { lock: "duration" },
    furion_sprout: { blockTime: "duration" },
    grimstroke_ink_trail: { weakenTime: "debuff_duration" },
    grimstroke_soul_chain: { lock: "chain_duration" },
    keeper_of_the_light_radiant_bind: {
      magicLoss: "magic_resistance",
      slowTime: "duration",
    },
    largo_catchy_lick: { push: "pull_distance" },
    lich_sinister_gaze: { lock: "AbilityChannelTime" },
    lion_voodoo: { lock: "duration" },
    lone_druid_savage_roar: { lock: "duration" },
    mars_arena_of_blood: { blockTime: "duration" },
    medusa_stone_gaze: { stun: "stone_duration", slow: "slow" },
    naga_siren_song_of_the_siren: { lock: "duration" },
    night_stalker_crippling_fear: { silence: "duration_night" },
    obsidian_destroyer_astral_imprisonment: { lock: "prison_duration" },
    oracle_fates_edict: { lock: "duration" },
    pudge_dismember: { lock: "AbilityChannelTime" },
    pudge_meat_hook: { push: "AbilityCastRange" },
    queenofpain_sonic_wave: { push: "knockback_distance" },
    rattletrap_power_cogs: { blockTime: "duration" },
    razor_static_link: { weakenTime: "drain_duration" },
    riki_smoke_screen: { silence: "AbilityDuration" },
    rubick_fade_bolt: { weakenTime: "duration" },
    shadow_demon_demonic_purge: {
      slow: "max_slow",
      slowTime: "AbilityDuration",
    },
    shadow_shaman_shackles: { lock: "channel_time" },
    shadow_shaman_voodoo: { lock: "duration" },
    shredder_whirling_death: { weakenTime: "duration" },
    silencer_glaives_of_wisdom: { silence: "silence_duration" },
    slark_essence_shift: { weakenTime: "duration" },
    slark_saltwater_shiv: { weakenTime: "duration" },
    storm_spirit_electric_vortex: {
      lock: "AbilityDuration",
      push: "electric_vortex_pull_distance",
    },
    tinker_deploy_turrets: { push: "drop_knockback_distance" },
    tinker_laser: { weakenTime: "duration" },
    tiny_toss: { lock: "duration" },
    troll_warlord_whirling_axes_melee: { weakenTime: "blind_duration" },
    tusk_ice_shards: { blockTime: "shard_duration" },
    undying_decay: { weakenTime: "decay_duration" },
    void_spirit_aether_remnant: { lock: "pull_duration" },
    warlock_fatal_bonds: { weakenTime: "duration" },
    winter_wyvern_winters_curse: { lock: "duration" },
  },
  protect: {
    abaddon_aphotic_shield: { barrierTime: "duration" },
    abaddon_borrowed_time: { saveTime: "duration" },
    abyssal_underlord_raid_boss: { barrierTime: "buff_duration" },
    bex_howling_mass: { barrierTime: "duration" },
    chaos_knight_phantasm: { saveTime: "invuln_duration" },
    crystal_maiden_glacial_guard: { barrierTime: "barrier_duration" },
    dark_willow_shadow_realm: { saveTime: "duration" },
    dazzle_innate_weave: { armor: "armor_change" },
    dazzle_shallow_grave: { saveTime: "duration" },
    ember_spirit_flame_guard: { barrierTime: "duration" },
    juggernaut_omni_slash: { saveTime: "duration" },
    kez_shodo_sai: { saveTime: "parry_duration" },
    life_stealer_infest: { regenPct: "self_regen" },
    marci_bodyguard: { barrierTime: "bodyguard_duration" },
    monkey_king_transfiguration: { saveTime: "transfiguration_duration" },
    muerta_pierce_the_veil: { saveTime: "duration" },
    naga_siren_mirror_image: { saveTime: "invuln_duration" },
    necrolyte_ghost_shroud: { saveTime: "duration", healAmp: "heal_bonus" },
    necrolyte_sadist: { regen: "regen" },
    nyx_assassin_spiked_carapace: { saveTime: "reflect_duration" },
    obsidian_destroyer_objurgation: { barrierTime: "barrier_duration" },
    omniknight_guardian_angel: { saveTime: "duration" },
    pangolier_gyroshell: { resistance: "magic_resistance" },
    pangolier_shield_crash: { barrierTime: "duration" },
    primal_beast_colossal: { slowResistance: "base_slow_resist" },
    puck_phase_shift: { saveTime: "duration" },
    puck_puckish: { healPct: "mana_and_health_restore_pct" },
    pugna_life_drain: { regen: "life_drain" },
    shadow_shaman_fowl_play: { saveTime: "invuln_duration" },
    skywrath_mage_shield_of_the_scion: { barrierTime: "barrier_duration" },
    spectre_dispersion: { reduction: "damage_reflection_pct" },
    templar_assassin_refraction: { barrierTime: "duration" },
    ursa_enrage: { reduction: "damage_reduction" },
    visage_summon_familiars_stone_form: { saveTime: "stone_duration" },
    void_spirit_resonant_pulse: { barrierTime: "buff_duration" },
  },
  mobility: {
    abaddon_death_coil: { hasteTime: "duration" },
    abyssal_underlord_dark_portal: { warp: "warp_channel_duration" },
    alchemist_chemical_rage: { hasteTime: "duration" },
    antimage_blink: { distance: "AbilityCastRange" },
    axe_culling_blade: { hasteTime: "speed_duration" },
    bex_howling_mass: { moveSpeed: "max_velocity" },
    bloodseeker_thirst: { speedPct: "bonus_movement_speed" },
    bounty_hunter_wind_walk: { hasteTime: "duration" },
    centaur_stampede: { hasteTime: "duration" },
    dark_seer_surge: { moveSpeed: "speed_boost", hasteTime: "duration" },
    doom_bringer_scorched_earth: { hasteTime: "duration" },
    dragon_knight_elder_dragon_form: {
      speed: "bonus_movement_speed",
      hasteTime: "duration",
    },
    earth_spirit_geomagnetic_grip: {
      distance: "cast_range_heroes",
      travelSpeed: "pull_units_per_second_heroes",
    },
    furion_teleportation: { warp: "AbilityCastPoint" },
    grimstroke_spirit_walk: { hasteTime: "buff_duration" },
    gyrocopter_afterburner: { hasteTime: "bonus_movespeed_duration" },
    hoodwink_scurry: { hasteTime: "duration" },
    huskar_life_break: {
      distance: "AbilityCastRange",
      travelSpeed: "charge_speed",
    },
    keeper_of_the_light_spirit_form: { hasteTime: "duration" },
    kez_grappling_claw: {
      distance: "AbilityCastRange",
      travelSpeed: "grapple_speed",
    },
    kunkka_admirals_rum: { hasteTime: "buff_duration" },
    legion_commander_press_the_attack: { hasteTime: "duration" },
    life_stealer_rage: { hasteTime: "duration" },
    lion_finger_of_death: { hasteTime: "punch_duration" },
    lycan_shapeshift: { hasteTime: "duration" },
    meepo_poof: { warp: "cast_duration" },
    mirana_leap: { hasteTime: "leap_bonus_duration" },
    monkey_king_primal_spring: { distance: "AbilityCastRange" },
    morphling_waveform: { distance: "AbilityCastRange", travelSpeed: "speed" },
    nevermore_frenzy: { hasteTime: "duration" },
    nyx_assassin_vendetta: { hasteTime: "duration" },
    ogre_magi_bloodlust: { hasteTime: "duration" },
    pangolier_gyroshell: { hasteTime: "duration" },
    pangolier_shield_crash: { distance: "jump_horizontal_distance" },
    phantom_assassin_blur: { hasteTime: "duration" },
    phantom_assassin_phantom_strike: { distance: "AbilityCastRange" },
    phantom_lancer_doppelwalk: { distance: "AbilityCastRange" },
    phoenix_icarus_dive: { distance: "dash_length" },
    queenofpain_blink: { distance: "AbilityCastRange" },
    rattletrap_hookshot: { distance: "AbilityCastRange", travelSpeed: "speed" },
    riki_blink_strike: { distance: "AbilityCastRange" },
    ringmaster_summon_unicycle: { moveSpeed: "max_speed" },
    shredder_timber_chain: {
      distance: "AbilityCastRange",
      travelSpeed: "speed",
    },
    slardar_sprint: { hasteTime: "duration" },
    slark_saltwater_shiv: { hasteTime: "duration" },
    spectre_reality: { travelSpeed: "min_speed" },
    spirit_breaker_bulldoze: { hasteTime: "duration" },
    spirit_breaker_nether_strike: { distance: "AbilityCastRange" },
    storm_spirit_ball_lightning: { travelSpeed: "ball_lightning_move_speed" },
    sven_warcry: { hasteTime: "duration" },
    techies_reactive_tazer: { hasteTime: "duration" },
    techies_suicide: { distance: "AbilityCastRange" },
    tinker_keen_teleport: { warp: "channel_time_tooltip" },
    tiny_toss: { distance: "AbilityCastRange" },
    troll_warlord_battle_trance: { hasteTime: "trance_duration" },
    tusk_snowball: {
      distance: "AbilityCastRange",
      travelSpeed: "snowball_speed",
    },
    undying_flesh_golem: { hasteTime: "duration" },
    vengefulspirit_nether_swap: { distance: "AbilityCastRange" },
    visage_grave_chill: { hasteTime: "chill_duration" },
    void_spirit_dissimilate: { distance: "first_ring_distance_offset" },
    weaver_shukuchi: {
      moveSpeed: "min_movespeed_override",
      hasteTime: "duration",
    },
    windrunner_tailwind: { hasteTime: "duration" },
    windrunner_windrun: { hasteTime: "AbilityDuration" },
    wisp_relocate: { warp: "cast_delay" },
  },
  intel: {
    bex_eldritch_grasp: { sightTime: "duration" },
    bounty_hunter_track: { sightTime: "duration" },
    clinkz_wind_walk: { stealth: "duration", fade: "fade_time" },
    faceless_void_chronosphere: { sightTime: "duration" },
    furion_sprout: { sightTime: "duration" },
    invoker_ghost_walk: { stealth: "duration" },
    kez_ravens_veil: { stealth: "buff_duration" },
    medusa_gorgon_grasp: { sightTime: "duration" },
    mirana_invis: { stealth: "duration" },
    night_stalker_darkness: { sightTime: "duration" },
    nyx_assassin_vendetta: { stealth: "duration", fade: "fade_time" },
    phantom_assassin_blur: { stealth: "duration" },
    pugna_life_drain: { sightTime: "AbilityDuration" },
    sandking_sand_storm: { stealth: "AbilityDuration", fade: "fade_delay" },
    silencer_last_word: { sightTime: "debuff_duration" },
    slardar_amplify_damage: { sightTime: "duration" },
    slark_shadow_dance: { stealth: "duration", fade: "fade_time" },
    sniper_shrapnel: { sight: "radius", sightTime: "duration" },
    templar_assassin_psionic_trap: { fade: "trap_fade_time" },
    weaver_shukuchi: { stealth: "duration" },
    zuus_heavenly_jump: { sightTime: "vision_duration" },
    zuus_thundergods_wrath: { sightTime: "sight_duration" },
  },
  forces: {
    beastmaster_summon_raptor: { count: "hawk_count" },
    bex_cosmic_horrors: {
      count: "horrors_per_hero",
      unitAttack: "horror_damage_tooltip",
      unitHealth: "horror_health",
    },
    brewmaster_primal_split: { unitTime: "duration" },
    lycan_summon_wolves: { unitHealth: "wolf_hp", unitAttack: "wolf_damage" },
    meepo_divided_we_stand: { count: "tooltip_clones" },
    ringmaster_funhouse_mirror: { count: "images_count" },
    shadow_shaman_mass_serpent_ward: { count: "ward_count" },
    undying_flesh_golem: { unitTime: "zombie_duration" },
    undying_tombstone: { unitTime: "duration" },
    witch_doctor_death_ward: { unitTime: "AbilityChannelTime" },
  },
  empower: {
    alchemist_chemical_rage: { buffTime: "duration" },
    arc_warden_magnetic_field: { buffTime: "duration" },
    bex_howling_mass: { buffTime: "duration" },
    bloodseeker_bloodrage: { buffTime: "duration" },
    bristleback_warpath: { buffTime: "stack_duration" },
    broodmother_insatiable_hunger: { buffTime: "duration" },
    chen_penitence: { buffTime: "duration" },
    clinkz_infernal_shred: { buffTime: "duration" },
    clinkz_strafe: { buffTime: "duration" },
    dark_willow_shadow_realm: { buffTime: "duration" },
    dazzle_nothl_projection: {
      buffTime: "max_duration",
      cooldownPct: "shadow_wave_cdr",
    },
    dragon_knight_elder_dragon_form: {
      castRange: "bonus_ability_cast_range",
      buffTime: "duration",
    },
    earth_spirit_stone_caller: { attackPct: "attack_damage_per_stone" },
    earthshaker_enchant_totem: { buffTime: "AbilityDuration" },
    elder_titan_ancestral_spirit: { buffTime: "buff_duration" },
    gyrocopter_flak_cannon: { buffTime: "AbilityDuration" },
    invoker_alacrity: { buffTime: "duration" },
    juggernaut_omni_slash: { buffTime: "duration" },
    keeper_of_the_light_spirit_form: {
      castRange: "cast_range",
      buffTime: "duration",
    },
    kez_falcon_rush: { buffTime: "duration" },
    largo_croak_of_genius: { buffTime: "duration" },
    legion_commander_overwhelming_odds: { buffTime: "duration" },
    lina_fiery_soul: { buffTime: "fiery_soul_stack_duration" },
    lion_finger_of_death: { buffTime: "punch_duration" },
    lone_druid_true_form: { buffTime: "duration" },
    lycan_shapeshift: { buffTime: "duration" },
    magnataur_empower: { buffTime: "empower_duration" },
    marci_bodyguard: { buffTime: "bodyguard_duration" },
    marci_unleash: { buffTime: "duration" },
    mirana_leap: { buffTime: "leap_bonus_duration" },
    morphling_replicate: { buffTime: "duration" },
    muerta_pierce_the_veil: { buffTime: "duration" },
    necrolyte_sadist: { buffTime: "regen_duration" },
    nevermore_frenzy: { buffTime: "duration" },
    night_stalker_darkness: { buffTime: "duration" },
    ogre_magi_bloodlust: { buffTime: "duration" },
    phantom_assassin_phantom_strike: { buffTime: "duration" },
    phantom_lancer_illusory_armaments: { buffTime: "duration" },
    primal_beast_uproar: { buffTime: "roar_duration" },
    ringmaster_strongman_tonic: { buffTime: "duration" },
    rubick_arcane_supremacy: { castRange: "cast_range" },
    rubick_curiosity: { attack: "curiosity_attack_damage" },
    rubick_spell_steal: { cooldownPct: "stolen_spell_cooldown_percent" },
    snapfire_lil_shredder: { buffTime: "buff_duration_tooltip" },
    sniper_take_aim: {
      range: "active_attack_range_bonus",
      buffTime: "duration",
    },
    sven_gods_strength: { buffTime: "AbilityDuration" },
    templar_assassin_refraction: { buffTime: "duration" },
    terrorblade_metamorphosis: { buffTime: "duration" },
    troll_warlord_battle_trance: { buffTime: "trance_duration" },
    troll_warlord_fervor: { attackSpeed: "attack_speed" },
    undying_flesh_golem: { buffTime: "duration" },
    winter_wyvern_arctic_burn: { buffTime: "duration" },
    wisp_overcharge: { buffTime: "duration" },
  },
  // A threshold, collection radius, cap or activation interval is not a gain.
  growth: {
    alchemist_goblins_greed: { gold: "bonus_gold_tooltip" },
    arc_warden_runic_infusion: { attributes: "all_attribute_bonus_per_stack" },
    axe_culling_blade: { armorGain: "armor_per_stack" },
    bounty_hunter_big_game_hunter: {
      goldPct: "kill_assist_gold_bonus_percent",
    },
    bounty_hunter_jinada: { gold: "gold_steal" },
    bounty_hunter_track: { gold: "bonus_gold_self" },
    chen_holy_persuasion: { goldPct: "gold_pct" },
    doom_bringer_devour: { gold: "bonus_gold" },
    legion_commander_duel: { damageGain: "reward_damage" },
    lich_death_charge: { xpPct: "xp_pct" },
    life_stealer_feast: { healthGain: "bonus_hp_per_hero" },
    lion_finger_of_death: { damageGain: "damage_per_kill" },
    muerta_supernatural: { ampGain: "spell_amp_per_stack" },
    necrolyte_reapers_scythe: { manaGain: "mana_per_kill" },
    nevermore_necromastery: { damageGain: "necromastery_damage_per_soul" },
    pudge_innate_graft_flesh: { attributes: "flesh_heap_strength_buff_amount" },
    pugna_oblivion_savant: { ampGain: "tower_scale" },
    rattletrap_armor_power: { armorGain: "armor_per_chainmail" },
    riki_backstab: { xp: "bonus_xp_kill" },
    rubick_curiosity: { damageGain: "curiosity_attack_damage" },
    silencer_brain_drain: { attributes: "permanent_int_steal_amount" },
    slark_essence_shift: { attributes: "stat_loss" },
    storm_spirit_galvanized: { manaGain: "perma_mp_per_kill" },
    tidehunter_leviathans_catch: { healthGain: "fish_health_bonus" },
  },
};

type StatParts = ReadonlyMap<AbilityStat, readonly AbilityStatPart[]>;
type ReadPart = (part: AbilityStatPart) => number | undefined;
export function roleMeasures(
  owner: string,
  role: Role,
  parts: StatParts,
  read: ReadNumber,
  readPart: ReadPart,
) {
  const result: Measure[] = [];
  const add = (axis: RatingAxis, value?: number) => {
    if (
      value !== undefined &&
      Number.isFinite(value) &&
      (axis !== "count" || Number.isInteger(value)) &&
      (value > 0 || (value === 0 && axis === "fade"))
    )
      result.push({ axis, value });
  };
  const fields = specific[role][owner];
  if (fields)
    for (const [axis, key] of Object.entries(fields))
      add(axis as RatingAxis, read(key));
  // Labels have already been checked against this owner and the pinned release.
  // The unit suffix distinguishes flat values from percentages with the same caption.
  function addParts(
    stat: AbilityStat,
    axis: RatingAxis,
    pattern?: RegExp,
    percent = false,
    negative = false,
  ) {
    if (fields?.[axis]) return;
    for (const part of parts.get(stat) ?? []) {
      if (
        part.value.includes("%") !== percent ||
        (pattern && !pattern.test(part.zh))
      )
        continue;
      const value = readPart(part);
      add(axis, negative && value !== undefined ? Math.abs(value) : value);
    }
  }
  switch (role) {
    case "disable":
      addParts("control", "stun", /眩晕|冻结时间|石化时间/u);
      addParts("control", "root", /缠绕|纠缠|诱捕|束缚持续/u);
      addParts("control", "silence", /沉默/u);
      addParts(
        "control",
        "lock",
        /恐惧|嘲讽|滞空|击退持续|缴械|禁锢|控制持续/u,
      );
      addParts("control", "slowTime", /减速/u);
      addParts("slow", "slow", undefined, true, true);
      addParts("weaken", "armorLoss", /护甲/u, false, true);
      addParts("weaken", "attackLoss", /攻击力/u, true, true);
      addParts("weaken", "attackSlow", /攻速|攻击速度/u, false, true);
      addParts("weaken", "magicLoss", /魔法抗性|魔抗/u, true, true);
      addParts("weaken", "amplify", /伤害加深/u, true);
      break;
    case "protect":
      if (owner === "warlock_shadow_word") add("regen", read("damage"));
      else
        addParts(
          "heal",
          "heal",
          /^(伤害\/治疗|治疗\/伤害|治疗|治疗量|基础治疗|初始治疗|薄葬治疗|治疗生命值总量|总伤害\/治疗|伤害)$/u,
        );
      addParts(
        "heal",
        "regen",
        /生命恢复|每秒恢复|每秒治疗量|每秒基础治疗|每秒伤害\/治疗|每秒获得生命|额外生命回复/u,
      );
      if (
        [
          "nyx_assassin_scarab_metabolism",
          "wisp_overcharge",
          "juggernaut_healing_ward",
          "phoenix_sun_ray",
        ].includes(owner)
      )
        addParts("heal", "regenPct", /最大生命/u, true);
      else addParts("heal", "healPct", /最大生命/u, true);
      addParts("heal", "leech", /吸血|伤害转为治疗|攻击英雄治疗量/u, true);
      addParts("heal", "healAmp", /治疗增强/u, true);
      addParts("shield", "shield", /护盾/u);
      addParts("shield", "block", /伤害格挡/u);
      addParts("defense", "health", /额外生命值/u);
      addParts("defense", "armor", /护甲/u);
      addParts("defense", "resistance", /魔法抗性/u, true);
      addParts("defense", "status", /^状态抗性(加成)?$/u, true);
      addParts("defense", "slowResistance", /^减速抗性$/u, true);
      addParts("defense", "evasion", /闪避/u, true);
      addParts(
        "defense",
        "reduction",
        /伤害降低|伤害减少|减少伤害|承伤降低/u,
        true,
      );
      break;
    case "mobility":
      addParts(
        "distance",
        "distance",
        /^(距离|跳跃距离|冲刺距离|突袭距离|最大距离|最大冲锋距离|摔扔距离|牵引距离|击飞距离)$/u,
      );
      addParts(
        "movement",
        "speedPct",
        /移速加成|移动速度(提升|加成|减缓\/加成|吸取)?$/u,
        true,
      );
      if (owner !== "weaver_shukuchi")
        addParts(
          "movement",
          "speed",
          /移动速度(加成|提升)|额外移动速度|移速加成|移速窃取|^移动速度$/u,
        );
      addParts(
        "movement",
        "moveSpeed",
        /变形后移动速度|最大移动速度|滚动速度/u,
      );
      break;
    case "intel":
      addParts("vision", "sight", /视野范围|真实视域范围/u);
      addParts("vision", "sightBonus", /额外夜间视野|视野加成/u);
      addParts("concealment", "sightTime", /视野持续时间|印记持续时间/u);
      addParts("concealment", "stealth", /隐身持续时间|伪装时间/u);
      addParts("concealment", "fade", /进入隐身时间|渐隐/u);
      break;
    case "forces":
      if (owner === "tinker_deploy_turrets") {
        const drops = read("drop_count");
        const perDrop = read("turrets_per_drop");
        if (drops && perDrop && drops > 0 && perDrop > 0)
          add("count", drops * perDrop);
      } else if (owner === "monkey_king_wukongs_command") {
        const inner = read("num_first_soldiers");
        const outer = read("num_second_soldiers");
        if (inner && outer && inner > 0 && outer > 0)
          add("count", inner + outer);
      } else addParts("count", "count");
      addParts("unitHealth", "unitHits", /生命格数/u);
      addParts("unitHealth", "hitsRequired", /摧毁所需|可承受攻击次数/u);
      addParts("unitHealth", "unitHealth", /生命值|基础生命/u);
      addParts("unitAttack", "unitAttack");
      addParts("unitAttack", "illusion", undefined, true);
      if (owner !== "clinkz_wind_walk")
        addParts("duration", "unitTime", /持续时间/u);
      else add("unitTime", read("skeleton_duration"));
      break;
    case "empower":
      addParts(
        "attack",
        "attack",
        /^(攻击力加成(（英雄）)?|攻击力提升|近战额外攻击力|额外基础攻击力|每层叠加攻击力加成)$/u,
      );
      addParts(
        "attack",
        "attackPct",
        /攻击力(加成|提升|百分比)|伤害加成|输出加成/u,
        true,
      );
      addParts("attackSpeed", "attackSpeed", /攻速|攻击速度/u);
      addParts("buff", "range", /^攻击距离/u);
      addParts("buff", "spellAmp", /技能增强/u, true);
      addParts("buff", "outgoing", /伤害增强/u, true);
      if (owner !== "keeper_of_the_light_chakra_magic")
        addParts(
          "buff",
          "mana",
          /^(魔法恢复|魔法回复|生命\/魔法恢复|最大魔法恢复)$/u,
        );
      if (owner !== "nyx_assassin_scarab_metabolism")
        addParts("buff", "manaPct", /魔法值回复|魔法值恢复/u, true);
      break;
  }
  return result;
}
