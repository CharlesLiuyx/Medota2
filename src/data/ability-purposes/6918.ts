import type { PurposeChanges } from "./definitions";

export const changes6918: PurposeChanges = {
  abaddon_aphotic_shield: {
    tags: ["barrier", "dispel", "hit", "area", "friendly"],
    branches: [{ tags: ["retaliate", "area"], requires: ["shard"] }],
  },
  abaddon_borrowed_time: {
    tags: ["heal", "dispel", "trigger"],
    branches: [
      { tags: ["extend", "friendly", "heal", "linked"], requires: ["scepter"] },
    ],
  },
  abaddon_death_coil: {
    tags: ["heal", "hit", "either", "cost"],
    events: [
      { target: "ally", phase: "hit", tags: ["heal"] },
      { target: "hero", phase: "hit", tags: ["hit"] },
    ],
    strength: {
      heal: {
        field: "damage_heal",
        hit: "不扣施法者的生命代价",
        values: [95, 170, 245, 320],
      },
      damage: {
        field: "damage_heal",
        hit: "不扣施法者的生命代价",
        values: [95, 170, 245, 320],
      },
    },
  },
  abaddon_frostmourne: { tags: ["slow", "dot", "attackSpeed"] },
  abaddon_withering_mist: { tags: ["antiHeal", "trigger"] },
  abyssal_underlord_atrophy_aura: { tags: ["weaken", "attack", "aura"] },
  abyssal_underlord_dark_portal: {
    tags: ["teleport", "relocate", "global", "friendly"],
    branches: [
      { tags: ["root", "area", "cooldown"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_underlord_9"],
        tags: ["dot"],
        talentLevel: 25,
      },
    ],
  },
  abyssal_underlord_firestorm: {
    tags: ["dot", "area", "zone"],
    branches: [
      { tags: ["friendly", "quantity", "interval"], requires: ["shard"] },
    ],
  },
  abyssal_underlord_pit_of_malice: {
    tags: ["root", "hit", "area", "zone"],
    branches: [
      { tags: ["widen"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_underlord_6"],
        tags: ["slow"],
        talentLevel: 15,
      },
    ],
    strength: {
      root: {
        field: "ensnare_duration",
        hit: "仅计一次触发",
        values: [1.5, 1.6, 1.7, 1.8],
      },
    },
  },
  abyssal_underlord_raid_boss: {
    tags: ["mitigate", "haste", "friendly", "trigger"],
  },
  alchemist_acid_spray: { tags: ["dot", "armorLoss", "area", "zone"] },
  alchemist_berserk_potion: {
    tags: ["attackSpeed", "haste", "regen", "dispel", "friendly"],
    requires: ["shard"],
  },
  alchemist_chemical_rage: { tags: ["interval", "haste", "regen", "dispel"] },
  alchemist_corrosive_weaponry: { tags: ["slow", "weaken"] },
  alchemist_goblins_greed: {
    tags: ["gold"],
    branches: [
      {
        tags: ["item", "grant", "friendly", "attack", "gold"],
        requires: ["scepter"],
      },
      {
        requires: ["talent:special_bonus_unique_alchemist_7"],
        tags: ["attack"],
        talentLevel: 15,
      },
    ],
  },
  alchemist_unstable_concoction: {
    tags: ["stun", "hit", "area", "charge", "cost"],
  },
  alchemist_unstable_concoction_throw: {
    parent: "alchemist_unstable_concoction",
  },
  ancient_apparition_bone_chill: {
    tags: ["attributeLoss", "slow", "trigger"],
    branches: [{ tags: ["enhance"], requires: ["scepter"] }],
  },
  ancient_apparition_chilling_touch: {
    tags: ["onHit", "range", "slow"],
    branches: [{ tags: ["cooldown"], requires: ["scepter"] }],
  },
  ancient_apparition_cold_feet: {
    tags: ["stun", "dot", "delay", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_ancient_apparition_1"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
    ],
  },
  ancient_apparition_ice_age: "unverified",
  ancient_apparition_ice_blast: {
    tags: ["antiHeal", "execute", "dot", "hit", "area", "global"],
    branches: [{ tags: ["freeze", "stun"], requires: ["shard"] }],
  },
  ancient_apparition_ice_blast_release: {
    parent: "ancient_apparition_ice_blast",
  },
  ancient_apparition_ice_vortex: {
    tags: ["magicLoss", "slow", "hit", "area", "zone"],
  },
  antimage_blink: {
    tags: ["blink"],
    branches: [
      {
        tags: ["burn", "antiHeal", "undispellable", "trigger"],
        requires: ["scepter"],
      },
    ],
  },
  antimage_counterspell: {
    tags: ["counter", "resistance"],
    branches: [{ tags: ["illusion", "trigger"], requires: ["shard"] }],
  },
  antimage_mana_break: {
    tags: ["burn", "onHit"],
    branches: [{ tags: ["burn", "enhance"], requires: ["scepter"] }],
  },
  antimage_mana_overload: "unverified",
  antimage_mana_void: { tags: ["hit", "stun", "area", "trigger"], wave: true },
  antimage_persectur: { tags: ["slow", "trigger"] },
  arc_warden_flux: {
    tags: ["dot", "slow", "trigger"],
    branches: [
      {
        tags: ["silence", "extend", "enhance", "trigger"],
        requires: ["scepter"],
      },
    ],
  },
  arc_warden_magnetic_field: {
    tags: ["evade", "attackSpeed", "area", "zone", "friendly"],
  },
  arc_warden_runic_infusion: { tags: ["permanent", "stats", "trigger"] },
  arc_warden_spark_wraith: { tags: ["hit", "slow", "trap"] },
  arc_warden_tempest_double: {
    tags: ["clone"],
    branches: [
      { tags: ["cooldown", "invisible", "haste"], requires: ["shard"] },
    ],
  },
  axe_battle_hunger: {
    tags: ["dot", "slow"],
    branches: [
      { tags: ["stack"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_axe_8"],
        tags: ["haste"],
        talentLevel: 10,
      },
    ],
  },
  axe_berserkers_call: {
    tags: ["taunt", "armor", "area"],
    branches: [{ tags: ["dot", "slow", "linked"], requires: ["shard"] }],
  },
  axe_counter_helix: {
    tags: ["retaliate", "area", "trigger"],
    branches: [
      { tags: ["weaken", "cooldown", "stack"], requires: ["scepter"] },
    ],
  },
  axe_culling_blade: {
    tags: ["hit", "refresh", "permanent", "armor", "haste", "trigger"],
  },
  axe_one_man_army: { tags: ["stats", "trigger"] },
  bane_brain_sap: {
    tags: ["hit", "heal"],
    branches: [{ tags: ["area", "cooldown"], requires: ["shard"] }],
    strength: {
      damage: {
        field: "brain_sap_damage",
        hit: "仅主目标",
        values: [90, 160, 230, 300],
      },
    },
  },
  bane_enfeeble: { tags: ["weaken", "dot"] },
  bane_fiends_grip: {
    tags: ["suppress", "dot", "burn", "channel"],
    branches: [
      { tags: ["illusion", "uncontrolled", "cooldown"], requires: ["scepter"] },
    ],
  },
  bane_ichor_of_nyctasha: { tags: ["permanent", "statusLoss", "trigger"] },
  bane_nightmare: { tags: ["sleep", "force", "either"] },
  bane_nightmare_end: { parent: "bane_nightmare" },
  batrider_firefly: { tags: ["terrain", "dot", "trees", "zone"] },
  batrider_flamebreak: {
    tags: ["push", "slow", "dot", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_batrider_2"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  batrider_flaming_lasso: {
    tags: ["suppress", "pull"],
    branches: [{ tags: ["multiple"], requires: ["scepter"] }],
  },
  batrider_smoldering_resin: { tags: ["dot", "onHit"] },
  batrider_sticky_napalm: {
    tags: ["slow", "amplify", "hit", "area"],
    wave: true,
    branches: [
      { tags: ["building"], requires: ["shard"], buildings: ["direct"] },
      {
        requires: ["talent:special_bonus_unique_batrider_6"],
        tags: ["modify"],
        talentLevel: 20,
      },
    ],
  },
  batrider_sticky_napalm_application_damage: {
    parent: "batrider_sticky_napalm",
  },
  beastmaster_drums_of_slom: {
    tags: ["hit", "heal", "area", "trigger"],
    requires: ["scepter"],
  },
  beastmaster_inner_beast: { tags: ["attackSpeed", "buffUnit"] },
  beastmaster_mark_of_the_beast: "unverified",
  beastmaster_primal_roar: {
    tags: ["stun", "hit", "push", "area"],
    wave: true,
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "hit"] },
      { target: "hero", phase: "impact", tags: ["push", "hit", "area"] },
    ],
  },
  beastmaster_summon_raptor: {
    tags: ["summon", "hit", "root"],
    strength: {
      root: {
        field: "dive_root_duration",
        hit: "战鹰俯冲命中",
        values: [0.4, 0.6, 0.8, 1],
      },
    },
  },
  beastmaster_summon_razorback: { tags: ["summon", "slow", "attackSlow"] },
  beastmaster_wild_axes: {
    tags: ["hit", "amplify", "area", "trees"],
    wave: true,
    branches: [
      { tags: ["amplify", "trigger"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_beastmaster_wild_axe_cooldown"],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  bloodseeker_blood_bath: {
    tags: ["silence", "hit", "area", "delay"],
    events: [
      { target: "hero", phase: "impact", tags: ["silence", "hit", "area"] },
    ],
    strength: {
      silence: {
        field: "silence_duration",
        hit: "延迟结束时仍在范围内",
        values: [3, 4, 5, 6],
      },
      damage: {
        field: "damage",
        hit: "延迟结束时仍在范围内",
        values: [100, 155, 210, 265],
      },
    },
  },
  bloodseeker_blood_mist: {
    status: "retired",
    note: "升级标记没有对应的可用栏位，本版神杖升级割裂。",
    replacement: "bloodseeker_rupture",
  },
  bloodseeker_bloodrage: {
    tags: ["attackSpeed", "spellAmp", "cost"],
    branches: [{ tags: ["onHit", "percentage"], requires: ["shard"] }],
  },
  bloodseeker_rupture: {
    tags: ["punish", "hit", "percentage"],
    branches: [{ tags: ["enhance", "quantity"], requires: ["scepter"] }],
  },
  bloodseeker_sanguivore: { tags: ["heal", "trigger"] },
  bloodseeker_thirst: { tags: ["haste", "vision", "trueSight", "trigger"] },
  bounty_hunter_big_game_hunter: { tags: ["gold", "trigger"] },
  bounty_hunter_jinada: {
    tags: ["onHit", "gold"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_bounty_hunter_jinada_no_cooldown",
        ],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  bounty_hunter_lookout: "unverified",
  bounty_hunter_shuriken_toss: {
    tags: ["hit", "slow", "bounce"],
    wave: true,
    branches: [{ tags: ["castRange", "crit", "gold"], requires: ["scepter"] }],
  },
  bounty_hunter_track: {
    tags: ["trueSight", "information", "amplify", "gold", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_bounty_hunter_8"],
        tags: ["vision"],
        talentLevel: 20,
      },
    ],
  },
  bounty_hunter_wind_walk: { tags: ["invisible", "haste", "phase", "stun"] },
  bounty_hunter_wind_walk_ally: {
    tags: ["invisible", "haste", "friendly"],
    requires: ["shard"],
  },
  brewmaster_cinder_brew: {
    tags: ["slow", "dot", "hit", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_brewmaster_4"],
        tags: ["fear"],
        talentLevel: 25,
      },
    ],
  },
  brewmaster_drunken_brawler: { tags: ["stance", "casting"] },
  brewmaster_liquid_courage: {
    tags: ["resistance", "haste", "trigger"],
    branches: [{ tags: ["friendly", "regen", "haste"], requires: ["shard"] }],
  },
  brewmaster_primal_split: {
    tags: ["clone", "survive"],
    buildings: ["units"],
    branches: [
      { tags: ["levels", "buffUnit", "modify"], requires: ["scepter"] },
    ],
  },
  brewmaster_primal_split_cancel: { parent: "brewmaster_primal_split" },
  brewmaster_thunder_clap: { tags: ["hit", "slow", "attackSlow", "area"] },
  bristleback_bristleback: {
    tags: ["mitigate", "retaliate", "trigger"],
    branches: [{ tags: ["multiHit", "area", "delay"], requires: ["scepter"] }],
  },
  bristleback_hairball: {
    tags: ["hit", "armorLoss", "slow", "area", "linked"],
    requires: ["shard"],
    wave: true,
  },
  bristleback_prickly: { tags: ["onHit", "casting"] },
  bristleback_quill_spray: { tags: ["hit", "area", "trigger"] },
  bristleback_viscous_nasal_goo: { tags: ["armorLoss", "slow"] },
  bristleback_warpath: { tags: ["attack", "haste", "trigger"] },
  broodmother_incapacitating_bite: { tags: ["slow", "blind", "amplify"] },
  broodmother_insatiable_hunger: {
    tags: ["attack", "lifesteal", "buffUnit"],
    branches: [
      { tags: ["attack", "stack"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_broodmother_1"],
        tags: ["interval"],
        talentLevel: 25,
      },
    ],
  },
  broodmother_spawn_spiderlings: { tags: ["summon", "hit", "slow", "trigger"] },
  broodmother_spiders_milk: { tags: ["heal", "trigger", "area"] },
  broodmother_spin_web: { tags: ["terrain", "haste", "zone"] },
  broodmother_sticky_snare: {
    tags: ["root", "reveal", "dot", "trap"],
    requires: ["scepter"],
  },
  centaur_double_edge: {
    tags: ["hit", "area", "cost"],
    wave: true,
    branches: [{ tags: ["slow", "stats", "stack"], requires: ["shard"] }],
  },
  centaur_hoof_stomp: {
    tags: ["stun", "hit", "area", "delay", "cost"],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "蓄力结束时仍在范围内",
        values: [1.6, 1.8, 2, 2.2],
        cooldown: [18, 16, 14, 12],
        mana: [100, 110, 120, 130],
      },
      damage: {
        field: "stomp_damage",
        hit: "蓄力结束时仍在范围内",
        values: [70, 140, 210, 280],
      },
    },
  },
  centaur_horsepower: { tags: ["haste"] },
  centaur_mount: {
    tags: ["relocate", "invulnerable", "friendly"],
    requires: ["scepter"],
    needs: "centaur_work_horse",
  },
  centaur_return: {
    tags: ["retaliate"],
    buildings: ["retaliation"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_centaur_1"],
        tags: ["aura", "friendly"],
        talentLevel: 25,
      },
    ],
  },
  centaur_stampede: { tags: ["haste", "hit", "slow", "global", "friendly"] },
  centaur_work_horse: {
    tags: ["haste", "relocate", "linked"],
    requires: ["scepter"],
  },
  chaos_knight_chaos_bolt: {
    tags: ["stun", "hit", "chance"],
    branches: [{ tags: ["illusion"], requires: ["shard"] }],
  },
  chaos_knight_chaos_strike: { tags: ["crit", "lifesteal", "chance"] },
  chaos_knight_fundamental_forging: { tags: ["item"] },
  chaos_knight_phantasm: {
    tags: ["illusion", "dispel"],
    branches: [
      {
        tags: ["quantity", "global", "chance", "illusion"],
        requires: ["scepter"],
      },
    ],
  },
  chaos_knight_reality_rift: {
    tags: ["pull", "move", "armorLoss"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_chaos_knight"],
        tags: ["modify"],
        talentLevel: 20,
      },
    ],
  },
  chen_divine_favor: { tags: ["regen", "armor", "friendly", "aura"] },
  chen_hand_of_god: {
    tags: ["heal", "global", "friendly"],
    branches: [
      {
        tags: [
          "channel",
          "debuffImmunity",
          "resistance",
          "cooldown",
          "healingAmp",
        ],
        requires: ["scepter"],
      },
      {
        requires: ["talent:special_bonus_unique_chen_12"],
        tags: ["dispel"],
        talentLevel: 25,
      },
    ],
  },
  chen_holy_persuasion: {
    tags: ["dominate", "gold", "haste", "attack", "buffUnit"],
    branches: [
      { tags: ["quantity", "levels", "dominate"], requires: ["shard"] },
    ],
  },
  chen_penitence: { tags: ["slow", "hit", "attackSpeed", "friendly"] },
  chen_zealot: { tags: ["summon", "revive"] },
  clinkz_burning_army: { tags: ["summon"], requires: ["scepter"] },
  clinkz_burning_barrage: {
    tags: ["multiHit", "channel", "area"],
    requires: ["shard"],
    wave: true,
  },
  clinkz_death_pact: { tags: ["toughness", "heal", "consume"] },
  clinkz_infernal_shred: { tags: ["buffAttack", "trigger"] },
  clinkz_scepter: "unverified",
  clinkz_searing_arrows: {
    tags: ["onHit", "cooperate"],
    buildings: ["attacks"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_clinkz_3"],
        tags: ["buffAttack"],
        talentLevel: 25,
      },
    ],
  },
  clinkz_strafe: { tags: ["attackSpeed", "range", "buffUnit"] },
  clinkz_wind_walk: {
    tags: ["invisible", "phase", "summon"],
    buildings: ["units"],
  },
  crystal_maiden_brilliance_aura: {
    tags: ["mana", "aura", "global", "friendly"],
  },
  crystal_maiden_crystal_clone: {
    tags: ["move", "dodge", "root", "delay", "linked"],
    requires: ["shard"],
  },
  crystal_maiden_crystal_nova: {
    tags: ["hit", "slow", "area"],
    strength: {
      damage: {
        field: "nova_damage",
        hit: "只计一名命中者",
        values: [110, 160, 210, 260],
      },
    },
  },
  crystal_maiden_freezing_field: {
    tags: ["multiHit", "slow", "area", "channel"],
    branches: [{ tags: ["root", "linked", "quantity"], requires: ["scepter"] }],
  },
  crystal_maiden_freezing_field_stop: {
    parent: "crystal_maiden_freezing_field",
  },
  crystal_maiden_frostbite: {
    tags: ["root", "disarm", "dot"],
    strength: {
      root: { field: "duration", hit: "仅英雄目标", values: [1.5, 2, 2.5, 3] },
    },
  },
  crystal_maiden_glacial_guard: { tags: ["barrier", "trigger"] },
  dark_seer_aggrandize: { tags: ["attackSpeed", "heal", "mana", "trigger"] },
  dark_seer_ion_shell: {
    tags: ["dot", "area", "friendly"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_dark_seer_14"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  dark_seer_normal_punch: {
    tags: ["stun", "strike", "illusion", "trigger"],
    requires: ["scepter"],
  },
  dark_seer_surge: {
    tags: ["haste", "phase", "friendly"],
    branches: [
      { tags: ["zone", "slow", "dot"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_dark_seer_3"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
    ],
  },
  dark_seer_vacuum: { tags: ["pull", "interrupt", "hit", "area"] },
  dark_seer_wall_of_replica: { tags: ["illusion", "hit", "slow", "zone"] },
  dark_willow_bedlam: { tags: ["multiHit", "area"] },
  dark_willow_bramble_maze: {
    tags: ["root", "dot", "area", "zone"],
    wave: true,
    strength: {
      root: {
        field: "latch_duration",
        hit: "仅计一株荆棘",
        values: [1, 1.5, 2, 2.5],
      },
    },
  },
  dark_willow_cursed_crown: {
    tags: ["stun", "delay", "area"],
    branches: [{ tags: ["root", "zone", "cooldown"], requires: ["shard"] }],
    events: [
      { target: "hero", phase: "expiry", tags: ["stun", "area", "delay"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "诅咒未被解除且到期",
        values: [1.5, 1.8, 2.1, 2.4],
        cooldown: [17, 15, 13, 11],
        mana: [80, 90, 100, 110],
      },
    },
  },
  dark_willow_pixie_dust: { tags: ["regen", "mana"] },
  dark_willow_shadow_realm: {
    tags: ["untargetable", "range", "onHit"],
    branches: [{ tags: ["onHit"], requires: ["scepter"] }],
  },
  dark_willow_terrorize: {
    tags: ["fear", "area", "delay"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_dark_willow_2"],
        tags: ["hit"],
        talentLevel: 25,
      },
    ],
  },
  dawnbreaker_break_of_dawn: {
    tags: ["attack", "vision", "time"],
    branches: [{ tags: ["healingAmp"], requires: ["scepter"] }],
  },
  dawnbreaker_celestial_hammer: {
    tags: ["hit", "dot", "slow", "area"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_dawnbreaker_celestial_hammer_targets_allies",
        ],
        tags: ["haste"],
        talentLevel: 10,
      },
    ],
  },
  dawnbreaker_converge: {
    tags: ["move", "linked"],
    needs: "dawnbreaker_celestial_hammer",
  },
  dawnbreaker_fire_wreath: {
    tags: ["strike", "stun", "area"],
    wave: true,
    branches: [
      { tags: ["debuffImmunity", "resistance", "cost"], requires: ["shard"] },
    ],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "strike", "area"] },
    ],
    strength: {
      stun: {
        field: "smash_stun_duration",
        hit: "只计最后一击，不计前段",
        values: [0.6, 0.8, 1, 1.2],
        cooldown: [17, 15, 13, 11],
        mana: [110, 110, 110, 110],
      },
    },
  },
  dawnbreaker_land: { parent: "dawnbreaker_solar_guardian" },
  dawnbreaker_luminosity: { tags: ["crit", "heal", "friendly", "area"] },
  dawnbreaker_solar_guardian: {
    tags: [
      "teleport",
      "heal",
      "stun",
      "hit",
      "dayNight",
      "global",
      "area",
      "channel",
    ],
    branches: [{ tags: ["aura", "extend"], requires: ["scepter"] }],
  },
  dazzle_innate_weave: {
    tags: ["armor", "armorLoss", "either", "area"],
    branches: [{ tags: ["heal"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["armor", "area"] },
      { target: "hero", phase: "hit", tags: ["armorLoss", "area"] },
    ],
  },
  dazzle_nothl_projection: { tags: ["transform", "invulnerable", "modify"] },
  dazzle_nothl_projection_end: { parent: "dazzle_nothl_projection" },
  dazzle_poison_touch: { tags: ["dot", "slow", "multiple"], wave: true },
  dazzle_rain_of_vermin: "unverified",
  dazzle_shadow_wave: {
    tags: ["heal", "hit", "area", "friendly"],
    branches: [{ tags: ["either", "strike", "bounce"], requires: ["scepter"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "friendly"] },
      { target: "hero", phase: "hit", tags: ["hit", "area"] },
    ],
    strength: {
      heal: {
        field: "damage",
        hit: "仅计一个友军",
        values: [85, 105, 125, 145],
      },
    },
  },
  dazzle_shallow_grave: { tags: ["survive", "healingAmp", "friendly"] },
  death_prophet_carrion_swarm: {
    tags: ["hit", "area"],
    wave: true,
    strength: {
      damage: {
        field: "damage",
        hit: "只计一名命中者",
        values: [100, 175, 250, 325],
      },
    },
  },
  death_prophet_exorcism: {
    tags: ["multiHit", "heal", "multiple"],
    buildings: ["direct"],
    branches: [{ tags: ["trigger", "hit", "heal"], requires: ["scepter"] }],
  },
  death_prophet_silence: {
    tags: ["silence", "area"],
    strength: {
      silence: {
        field: "AbilityDuration",
        hit: "弹道落点命中",
        values: [3.5, 4, 4.5, 5],
      },
    },
  },
  death_prophet_spirit_siphon: {
    tags: ["dot", "heal"],
    branches: [{ tags: ["quantity", "fear"], requires: ["shard"] }],
  },
  death_prophet_witchcraft: { tags: ["haste", "cooldown", "scales"] },
  disruptor_electromagnetic_repulsion: {
    tags: ["push", "hit", "area", "trigger"],
  },
  disruptor_glimpse: {
    tags: ["displace", "hit"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_disruptor_4"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  disruptor_kinetic_fence: {
    tags: ["block", "push", "area", "zone"],
    requires: ["shard"],
  },
  disruptor_kinetic_field: {
    tags: ["block", "zone"],
    branches: [{ tags: ["modify"], requires: ["shard"] }],
  },
  disruptor_static_storm: {
    tags: ["silence", "dot", "area", "zone"],
    branches: [{ tags: ["mute"], requires: ["scepter"] }],
  },
  disruptor_thunder_strike: {
    tags: ["multiHit", "slow", "attackSlow", "vision", "area"],
    wave: true,
  },
  doom_bringer_devour: {
    tags: ["gold", "learn", "consume"],
    branches: [{ tags: ["quantity", "spellAmp"], requires: ["shard"] }],
  },
  doom_bringer_doom: {
    tags: ["silence", "antiHeal", "purge", "dot"],
    branches: [
      { tags: ["breakPassive", "area"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_doom_10"],
        tags: ["mute"],
        talentLevel: 25,
      },
    ],
  },
  doom_bringer_empty1: "slot",
  doom_bringer_empty2: "slot",
  doom_bringer_infernal_blade: {
    tags: ["dot", "stun", "percentage"],
    events: [
      { target: "hero", phase: "hit", tags: ["stun"] },
      { target: "hero", phase: "channel", tags: ["dot", "percentage"] },
    ],
    strength: {
      stun: {
        field: "ministun_duration",
        hit: "只计命中时的短晕",
        values: [0.66, 0.66, 0.66, 0.66],
        cooldown: [13, 10, 7, 4],
        mana: [35, 35, 35, 35],
      },
    },
  },
  doom_bringer_lvl_pain: { tags: ["hit", "area", "delay", "trigger"] },
  doom_bringer_scorched_earth: { tags: ["dot", "haste", "regen", "area"] },
  dragon_knight_breathe_fire: { tags: ["hit", "weaken", "area"], wave: true },
  dragon_knight_dragon_blood: { tags: ["regen", "armor"] },
  dragon_knight_dragon_tail: {
    tags: ["stun", "hit", "area"],
    wave: true,
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "仅主目标",
        values: [1.8, 2, 2.2, 2.4],
        cooldown: [16, 14, 12, 10],
        mana: [70, 80, 90, 100],
      },
      damage: { field: "damage", hit: "仅主目标", values: [60, 90, 120, 150] },
    },
  },
  dragon_knight_elder_dragon_form: {
    tags: [
      "transform",
      "castRange",
      "haste",
      "dot",
      "cleave",
      "slow",
      "attackSlow",
      "scales",
    ],
    buildings: ["attacks"],
    branches: [
      { tags: ["levels", "terrain", "resistance"], requires: ["scepter"] },
    ],
  },
  dragon_knight_fireball: {
    tags: ["dot", "area", "zone"],
    requires: ["shard"],
  },
  dragon_knight_wyrms_wrath: { tags: ["widen", "onHit"] },
  drow_ranger_frost_arrows: {
    tags: ["slow", "onHit"],
    branches: [
      { tags: ["antiHeal", "hit", "area", "stack"], requires: ["scepter"] },
    ],
  },
  drow_ranger_glacier: {
    tags: ["terraform", "push", "vision", "range", "friendly"],
    requires: ["shard"],
  },
  drow_ranger_marksmanship: { tags: ["buffAttack", "chance"] },
  drow_ranger_multishot: {
    tags: ["multiHit", "slow", "area", "channel"],
    wave: true,
  },
  drow_ranger_trueshot: { tags: ["stats", "aura", "friendly"] },
  drow_ranger_wave_of_silence: {
    tags: ["silence", "push", "reveal", "area"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_drow_ranger_gust_selfmovespeed",
        ],
        tags: ["haste"],
        talentLevel: 20,
      },
    ],
    events: [
      { target: "hero", phase: "hit", tags: ["push", "silence", "area"] },
    ],
    strength: {
      silence: {
        field: "silence_duration",
        hit: "不叠加击退时间",
        values: [3, 4, 5, 6],
      },
    },
  },
  earth_spirit_boulder_smash: {
    tags: ["push", "relocate", "slow", "hit", "either"],
  },
  earth_spirit_geomagnetic_grip: {
    tags: ["relocate", "silence", "hit", "area"],
    branches: [{ tags: ["cooldown", "castRange"], requires: ["shard"] }],
    strength: {
      silence: {
        field: "duration",
        hit: "被拉回的残岩经过目标",
        values: [2.3, 2.7, 3.1, 3.5],
      },
    },
  },
  earth_spirit_magnetize: {
    tags: ["dot", "transfer", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_earth_spirit_2"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  earth_spirit_petrify: {
    tags: ["banish", "hit", "either"],
    requires: ["scepter"],
  },
  earth_spirit_rolling_boulder: { tags: ["dash", "stun", "hit"] },
  earth_spirit_stone_caller: { tags: ["modify", "carrier", "linked"] },
  earthshaker_aftershock: {
    tags: ["stun", "hit", "area", "trigger"],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
  },
  earthshaker_echo_slam: { tags: ["hit", "multiHit", "area"] },
  earthshaker_enchant_totem: {
    tags: ["buffAttack", "attack", "range"],
    branches: [{ tags: ["jump", "cleave"], requires: ["scepter"] }],
  },
  earthshaker_fissure: {
    tags: ["block", "stun", "hit", "area"],
    wave: true,
    branches: [{ tags: ["cooldown", "linked", "stun"], requires: ["shard"] }],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "不加封路时间",
        values: [1, 1.2, 1.4, 1.6],
        cooldown: [18, 17, 16, 15],
        mana: [115, 120, 125, 130],
      },
      damage: {
        field: "fissure_damage",
        hit: "不加封路时间",
        values: [100, 160, 220, 280],
      },
    },
  },
  earthshaker_slugger: { tags: ["hit", "area", "trigger"] },
  elder_titan_ancestral_spirit: {
    tags: ["attack", "haste", "armor", "hit", "linked"],
    branches: [
      { tags: ["debuffImmunity", "resistance"], requires: ["scepter"] },
    ],
  },
  elder_titan_earth_splitter: {
    tags: ["percentage", "slow", "delay", "area"],
    wave: true,
  },
  elder_titan_echo_stomp: {
    tags: ["sleep", "hit", "area", "channel"],
    branches: [{ tags: ["teleport", "cooldown"], requires: ["shard"] }],
  },
  elder_titan_momentum: {
    tags: ["armor"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_elder_titan_momentum_attack_speed",
        ],
        tags: ["attackSpeed"],
        talentLevel: 15,
      },
    ],
  },
  elder_titan_move_spirit: { parent: "elder_titan_ancestral_spirit" },
  elder_titan_natural_order: { tags: ["armorLoss", "magicLoss", "aura"] },
  elder_titan_return_spirit: { parent: "elder_titan_ancestral_spirit" },
  ember_spirit_activate_fire_remnant: { parent: "ember_spirit_fire_remnant" },
  ember_spirit_fire_remnant: {
    tags: ["move", "hit", "area", "linked"],
    branches: [
      { tags: ["castRange", "quantity"], requires: ["scepter"] },
      { tags: ["quantity", "trigger"], requires: ["shard"] },
    ],
  },
  ember_spirit_flame_guard: { tags: ["barrier", "dot", "area"] },
  ember_spirit_immolation: {
    tags: ["dot", "area"],
    branches: [{ tags: ["dot", "widen", "linked"], requires: ["shard"] }],
  },
  ember_spirit_searing_chains: {
    tags: ["root", "dot", "multiple"],
    strength: {
      root: {
        field: "duration",
        hit: "目标被锁链选中",
        values: [1.25, 1.75, 2.25, 2.75],
      },
    },
  },
  ember_spirit_sleight_of_fist: {
    tags: ["strike", "returnToOrigin", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_ember_spirit_4"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  enchantress_bunny_hop: {
    tags: ["jump", "dodge", "strike", "multiple"],
    requires: ["shard"],
  },
  enchantress_enchant: {
    tags: ["dominate", "purge", "slow"],
    branches: [
      { tags: ["quantity", "dominate"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_enchantress_enchant_armor"],
        tags: ["armor"],
        talentLevel: 10,
      },
      {
        requires: [
          "talent:special_bonus_unique_enchantress_enchant_attackspeed",
        ],
        tags: ["attackSpeed"],
        talentLevel: 15,
      },
    ],
  },
  enchantress_impetus: { tags: ["onHit", "trigger"] },
  enchantress_little_friends: {
    tags: ["root", "force", "area"],
    requires: ["scepter"],
  },
  enchantress_natures_attendants: {
    tags: ["heal", "area", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_enchantress_6"],
        tags: ["haste"],
        talentLevel: 10,
      },
    ],
  },
  enchantress_rabblerouser: { tags: ["buffUnit"] },
  enchantress_untouchable: { tags: ["attackSlow", "trigger"] },
  enigma_black_hole: {
    tags: ["suppress", "pull", "dot", "area", "channel"],
    branches: [{ tags: ["percentage", "pull"], requires: ["scepter"] }],
  },
  enigma_demonic_conversion: { tags: ["summon", "cost"] },
  enigma_event_horizon: { tags: ["slow", "area", "trigger"] },
  enigma_malefice: {
    tags: ["stun", "multiHit"],
    branches: [
      {
        tags: ["extend", "summon"],
        requires: ["shard"],
        target: "enemy",
        note: "目标每次被眩晕时生成虚灵体。",
      },
    ],
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "multiHit"] },
      {
        target: "hero",
        phase: "hit",
        tags: ["stun", "summon"],
        requires: ["shard"],
      },
      {
        target: "creep",
        phase: "hit",
        tags: ["stun", "summon"],
        requires: ["shard"],
      },
    ],
  },
  enigma_midnight_pulse: { tags: ["dot", "percentage", "area", "zone"] },
  faceless_void_chronosphere: {
    tags: ["restrict", "reveal", "area", "zone", "either"],
    buildings: ["suppress"],
  },
  faceless_void_distortion_field: {
    tags: ["projectileSlow", "aura", "friendly"],
  },
  faceless_void_time_dilation: {
    tags: ["extendCooldown", "dot", "slow", "attackSlow", "area"],
    branches: [{ tags: ["attackSpeed", "haste", "slow"], requires: ["shard"] }],
  },
  faceless_void_time_lock: { tags: ["stun", "strike", "chance"] },
  faceless_void_time_walk: {
    tags: ["move", "heal"],
    branches: [{ tags: ["area", "stun", "linked"], requires: ["scepter"] }],
  },
  faceless_void_time_walk_reverse: {
    tags: ["returnToOrigin", "linked"],
    requires: ["scepter"],
    needs: "faceless_void_time_walk",
  },
  furion_curse_of_the_forest: {
    tags: ["dot", "slow", "reveal", "area", "trees"],
    requires: ["shard"],
  },
  furion_force_of_nature: { tags: ["summon", "trees"] },
  furion_greater_sprout: "unverified",
  furion_spirit_of_the_forest: { tags: ["attack", "trees", "trigger"] },
  furion_sprout: { tags: ["block", "vision", "hit", "trees"] },
  furion_summon_fey: "unverified",
  furion_teleportation: {
    tags: ["teleport", "barrier", "global"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_furion_3"],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  furion_wrath_of_nature: {
    tags: ["bounce", "global", "multiple"],
    wave: true,
    branches: [{ tags: ["root"], requires: ["scepter"] }],
  },
  generic_hidden: "slot",
  grimstroke_dark_artistry: { tags: ["hit", "slow", "area"] },
  grimstroke_dark_portrait: { tags: ["illusion"], requires: ["scepter"] },
  grimstroke_ink_creature: { tags: ["silence", "hit", "trigger"] },
  grimstroke_ink_over: "unverified",
  grimstroke_ink_trail: { tags: ["weaken"] },
  grimstroke_soul_chain: {
    tags: ["leash", "modify", "multiple"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_grimstroke_soul_chain_reflect_damage",
        ],
        tags: ["spellAmp"],
        talentLevel: 15,
      },
    ],
  },
  grimstroke_spirit_walk: {
    tags: ["stun", "dot", "haste", "area", "friendly", "delay"],
    branches: [{ tags: ["dispel", "heal"], requires: ["shard"] }],
  },
  gyrocopter_afterburner: { tags: ["haste", "trigger"] },
  gyrocopter_call_down: { tags: ["multiHit", "slow", "area", "zone"] },
  gyrocopter_flak_cannon: { tags: ["buffAttack", "multiple"] },
  gyrocopter_homing_missile: {
    tags: ["stun", "hit", "delay"],
    branches: [{ tags: ["multiHit", "area", "linked"], requires: ["shard"] }],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "导弹到达且未被击落",
        values: [1.3, 1.7, 2.1, 2.5],
        cooldown: [26, 21, 16, 11],
        mana: [120, 120, 120, 120],
      },
      damage: {
        field: "hit_damage",
        hit: "导弹到达且未被击落",
        values: [90, 180, 270, 360],
      },
    },
  },
  gyrocopter_rocket_barrage: { tags: ["multiHit", "area"] },
  gyrocopter_side_gunner_spawn_ability: {
    tags: ["strike", "trigger"],
    requires: ["scepter"],
  },
  hoodwink_acorn_shot: {
    tags: ["bounce", "strike", "slow", "trees"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_hoodwink_acorn_shot_charges"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  hoodwink_bushwhack: {
    tags: ["stun", "pull", "dot", "obscure", "area", "trees"],
  },
  hoodwink_decoy: {
    tags: ["invisible", "haste", "illusion", "linked", "trigger"],
    requires: ["scepter"],
  },
  hoodwink_hunters_boomerang: {
    tags: ["amplify", "hit", "slow", "area"],
    requires: ["shard"],
    wave: true,
  },
  hoodwink_mistwoods_wayfarer: { tags: ["evade", "trees", "chance"] },
  hoodwink_scurry: { tags: ["haste", "phase", "evade", "trees"] },
  hoodwink_sharpshooter: {
    tags: ["hit", "breakPassive", "slow", "charge"],
    branches: [
      { tags: ["enhance"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_hoodwink_sharpshooter_vision"],
        tags: ["vision"],
        talentLevel: 20,
      },
    ],
  },
  hoodwink_sharpshooter_release: { parent: "hoodwink_sharpshooter" },
  huskar_berserkers_blood: {
    tags: ["attackSpeed", "regen", "resistance", "trigger"],
    branches: [
      { tags: ["cost", "dispel", "heal", "delay"], requires: ["shard"] },
    ],
  },
  huskar_blood_magic: { tags: ["modify", "cost"] },
  huskar_burning_spear: { tags: ["dot", "onHit", "cost"] },
  huskar_inner_fire: {
    tags: ["push", "hit", "silence", "area"],
    events: [
      {
        target: "hero",
        phase: "hit",
        tags: ["push", "hit", "silence", "area"],
      },
    ],
    strength: {
      silence: {
        field: "disarm_duration",
        hit: "不叠加击退时间",
        values: [1.5, 2, 2.5, 3],
      },
      damage: {
        field: "damage",
        hit: "只计一名命中者",
        values: [110, 180, 250, 320],
      },
    },
  },
  huskar_life_break: {
    tags: [
      "percentage",
      "jump",
      "slow",
      "attackSlow",
      "debuffImmunity",
      "resistance",
      "dispel",
      "cost",
    ],
    branches: [{ tags: ["taunt", "castRange"], requires: ["scepter"] }],
  },
  invoker_alacrity: {
    tags: ["attackSpeed", "attack", "friendly"],
    needs: "invoker_invoke",
  },
  invoker_chaos_meteor: { tags: ["dot", "area"], needs: "invoker_invoke" },
  invoker_cold_snap: {
    tags: ["stun", "hit", "trigger"],
    needs: "invoker_invoke",
  },
  invoker_deafening_blast: {
    tags: ["push", "disarm", "hit", "area"],
    needs: "invoker_invoke",
    branches: [
      {
        requires: ["talent:special_bonus_unique_invoker_2"],
        tags: ["widen"],
        talentLevel: 25,
      },
    ],
  },
  invoker_emp: {
    tags: ["burn", "hit", "area", "delay"],
    needs: "invoker_invoke",
    branches: [{ tags: ["pull"], requires: ["shard"] }],
  },
  invoker_empty1: "slot",
  invoker_empty2: "slot",
  invoker_exort: {
    tags: ["attack", "stats"],
    branches: [{ tags: ["levels"], requires: ["scepter"] }],
  },
  invoker_forge_spirit: {
    tags: ["summon", "armorLoss"],
    needs: "invoker_invoke",
  },
  invoker_ghost_walk: {
    tags: ["invisible", "regen", "mana", "slow"],
    needs: "invoker_invoke",
    branches: [
      { tags: ["dot", "linked", "area"], requires: ["shard"], wave: true },
    ],
  },
  invoker_ice_wall: {
    tags: ["slow", "dot", "area", "zone"],
    needs: "invoker_invoke",
    branches: [{ tags: ["root", "hit", "delay"], requires: ["scepter"] }],
  },
  invoker_invoke: { tags: ["learn", "cooldown", "levels"] },
  invoker_quas: {
    tags: ["regen", "stats"],
    branches: [{ tags: ["levels"], requires: ["scepter"] }],
  },
  invoker_sun_strike: {
    tags: ["hit", "area", "global", "delay"],
    needs: "invoker_invoke",
    branches: [
      { tags: ["multiple", "quantity"], requires: ["scepter"] },
      { tags: ["summon", "trigger"], requires: ["shard"] },
    ],
  },
  invoker_tornado: {
    tags: ["banish", "hit", "purge", "area"],
    needs: "invoker_invoke",
    branches: [{ tags: ["zone", "dot"], requires: ["scepter"] }],
  },
  invoker_wex: {
    tags: ["haste", "attackSpeed", "stats"],
    branches: [{ tags: ["levels"], requires: ["scepter"] }],
  },
  jakiro_double_trouble: { tags: ["modify", "strike"] },
  jakiro_dual_breath: { tags: ["dot", "slow", "area"], wave: true },
  jakiro_ice_path: {
    tags: ["stun", "hit", "area", "zone"],
    wave: true,
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
  },
  jakiro_liquid_fire: {
    tags: ["dot", "attackSlow", "onHit", "area"],
    wave: true,
    buildings: ["attacks"],
    branches: [{ tags: ["discount", "modify"], requires: ["shard"] }],
  },
  jakiro_liquid_ice: {
    tags: ["slow", "onHit"],
    branches: [{ tags: ["discount", "modify"], requires: ["shard"] }],
  },
  jakiro_macropyre: {
    tags: ["dot", "area", "zone"],
    wave: true,
    branches: [{ tags: ["slow", "extend"], requires: ["scepter"] }],
  },
  juggernaut_blade_dance: { tags: ["crit", "chance"] },
  juggernaut_blade_fury: {
    tags: ["dot", "debuffImmunity", "resistance", "dispel", "area"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_juggernaut_blade_fury_movespeed",
        ],
        tags: ["haste"],
        talentLevel: 15,
      },
    ],
  },
  juggernaut_bladeform: { tags: ["stats", "haste", "trigger"] },
  juggernaut_healing_ward: {
    tags: ["heal", "area", "friendly", "carrier"],
    branches: [{ tags: ["toughness", "healingAmp"], requires: ["shard"] }],
  },
  juggernaut_omni_slash: {
    tags: [
      "multiHit",
      "strike",
      "invulnerable",
      "attackSpeed",
      "dispel",
      "multiple",
    ],
    wave: true,
  },
  juggernaut_swift_slash: {
    tags: ["strike", "multiHit"],
    requires: ["scepter"],
  },
  juggernaut_trinity: "unverified",
  juggernaut_vaulted_strike: "unverified",
  keeper_of_the_light_blinding_light: { tags: ["blind", "push", "area"] },
  keeper_of_the_light_bright_speed: { tags: ["haste", "vision"] },
  keeper_of_the_light_chakra_magic: {
    tags: ["mana", "cooldown", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_keeper_of_the_light_14"],
        tags: ["dispel"],
        talentLevel: 25,
      },
    ],
  },
  keeper_of_the_light_illuminate: {
    tags: ["hit", "vision", "area", "charge", "channel"],
  },
  keeper_of_the_light_illuminate_end: {
    parent: "keeper_of_the_light_illuminate",
  },
  keeper_of_the_light_radiant_bind: {
    tags: ["magicLoss", "slow"],
    needs: "keeper_of_the_light_spirit_form",
    branches: [{ tags: ["quantity"], requires: ["shard"] }],
  },
  keeper_of_the_light_spirit_form: {
    tags: ["transform", "castRange", "haste", "modify"],
    branches: [{ tags: ["healingAmp"], requires: ["shard"] }],
  },
  keeper_of_the_light_will_o_wisp: {
    tags: ["force", "hit", "zone", "area"],
    requires: ["scepter"],
  },
  kez_echo_slash: { tags: ["strike", "multiHit", "slow", "area"], wave: true },
  kez_falcon_rush: {
    tags: ["buffAttack", "dash", "strike", "phase", "resistance"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_kez_falcon_rush_attack_speed"],
        tags: ["attackSpeed"],
        talentLevel: 20,
      },
    ],
  },
  kez_grappling_claw: { tags: ["move", "strike", "slow", "trees"] },
  kez_kazurai_katana: {
    tags: ["dot", "onHit"],
    branches: [{ tags: ["lifesteal", "stun", "trigger"], requires: ["shard"] }],
  },
  kez_raptor_dance: {
    tags: ["percentage", "lifesteal", "invulnerable", "dispel", "area"],
    wave: true,
  },
  kez_ravens_veil: { tags: ["invisible", "obscure", "dispel", "haste"] },
  kez_shodo_sai: {
    tags: ["damageBlock", "crit", "stun", "chance", "trigger", "cost"],
    branches: [{ tags: ["stun", "crit"], requires: ["shard"] }],
  },
  kez_shodo_sai_parry_cancel: { parent: "kez_shodo_sai" },
  kez_switch_weapons: {
    tags: ["stance", "modify"],
    branches: [{ tags: ["refresh"], requires: ["scepter"] }],
  },
  kez_talon_toss: { tags: ["silence", "strike"] },
  kunkka_admirals_rum: { tags: ["defer", "haste", "trigger"] },
  kunkka_ghostship: {
    tags: ["stun", "hit", "defer", "area", "friendly"],
    branches: [{ tags: ["multiHit"], requires: ["scepter"] }],
  },
  kunkka_return: { parent: "kunkka_x_marks_the_spot" },
  kunkka_tidal_wave: {
    tags: ["push", "hit", "disarm", "area"],
    requires: ["shard"],
    wave: true,
  },
  kunkka_tidebringer: {
    tags: ["cleave", "attack", "area"],
    wave: true,
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_kunkka_tidebringer_armor_pierce",
        ],
        tags: ["buffAttack"],
        talentLevel: 25,
      },
      {
        requires: ["talent:special_bonus_unique_kunkka_tidebringer_slow"],
        tags: ["slow"],
        talentLevel: 10,
      },
    ],
  },
  kunkka_torrent: {
    tags: ["stun", "hit", "slow", "lift", "area", "delay"],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "lift", "area"] },
      { target: "hero", phase: "expiry", tags: ["slow", "area"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "不重复加击飞和减速",
        values: [1.4, 1.4, 1.4, 1.4],
        cooldown: [16, 14, 12, 10],
        mana: [90, 90, 90, 90],
      },
    },
  },
  kunkka_x_marks_the_spot: { tags: ["displace", "returnToOrigin", "either"] },
  largo_amphibian_rhapsody: {
    tags: ["stance", "grant", "cost"],
    branches: [
      { tags: ["recast"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_largo_6"],
        tags: ["armor", "aura"],
        talentLevel: 20,
      },
    ],
  },
  largo_catchy_lick: {
    tags: ["pull", "dispel", "purge", "hit", "either"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_largo_8"],
        tags: ["quantity"],
        talentLevel: 20,
      },
    ],
  },
  largo_croak_of_genius: {
    tags: ["grant", "discount", "hit", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_largo_3"],
        tags: ["percentage"],
        talentLevel: 15,
      },
    ],
  },
  largo_encore: {
    tags: ["casting", "friendly"],
    branches: [
      { tags: ["friendly", "grant", "multiple"], requires: ["shard"] },
    ],
  },
  largo_frogstomp: { tags: ["stun", "multiHit", "slow", "area", "zone"] },
  largo_song_double_time: {
    tags: ["haste", "resistance", "area", "friendly"],
    needs: "largo_amphibian_rhapsody",
    branches: [
      {
        tags: ["cooperate", "linked"],
        requires: ["scepter"],
        note: "神杖允许每次节拍同时弹奏两首乐曲。",
      },
    ],
  },
  largo_song_fight_song: {
    tags: ["hit", "spellAmp", "onHit", "area", "friendly"],
    needs: "largo_amphibian_rhapsody",
    branches: [{ tags: ["hit", "trigger"], requires: ["scepter"] }],
  },
  largo_song_good_vibrations: {
    tags: ["heal", "area", "friendly"],
    needs: "largo_amphibian_rhapsody",
    branches: [
      {
        tags: ["cooperate", "linked"],
        requires: ["scepter"],
        note: "神杖允许每次节拍同时弹奏两首乐曲。",
      },
    ],
  },
  legion_commander_duel: {
    tags: ["force", "permanent", "attack", "mute", "silence", "cost"],
    branches: [
      { tags: ["linked", "dispel", "regen", "haste"], requires: ["scepter"] },
      {
        requires: [
          "talent:special_bonus_unique_legion_commander_duel_refresh_on_victory",
        ],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  legion_commander_moment_of_courage: { tags: ["retaliate", "lifesteal"] },
  legion_commander_outfight_them: { tags: ["armor", "friendly", "trigger"] },
  legion_commander_overwhelming_odds: {
    tags: ["hit", "slow", "attackSpeed", "area"],
    branches: [{ tags: ["barrier", "widen"], requires: ["shard"] }],
  },
  legion_commander_press_the_attack: {
    tags: ["dispel", "haste", "regen", "friendly"],
    branches: [{ tags: ["area", "haste"], requires: ["scepter"] }],
  },
  leshrac_defilement: { tags: ["widen"] },
  leshrac_diabolic_edict: {
    tags: ["multiHit", "area", "zone"],
    wave: true,
    buildings: ["direct"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_leshrac_7"],
        tags: ["quantity"],
        talentLevel: 20,
      },
    ],
  },
  leshrac_greater_lightning_storm: {
    tags: ["disarm", "amplify", "ethereal", "slow", "haste", "area"],
    requires: ["scepter"],
  },
  leshrac_lightning_storm: { tags: ["bounce", "slow", "multiple"], wave: true },
  leshrac_pulse_nova: { tags: ["dot", "area"], wave: true },
  leshrac_split_earth: {
    tags: ["stun", "hit", "area"],
    wave: true,
    branches: [{ tags: ["multiHit", "widen"], requires: ["shard"] }],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
  },
  lich_chain_frost: {
    tags: ["bounce", "multiHit", "slow"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_lich_7"],
        tags: ["modify"],
        talentLevel: 20,
      },
    ],
  },
  lich_death_charge: { tags: ["xp", "mana", "cost", "consume"] },
  lich_frost_nova: { tags: ["hit", "slow", "attackSlow", "area"], wave: true },
  lich_frost_shield: {
    tags: ["mitigate", "dot", "slow", "friendly", "area"],
    buildings: ["defend"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_lich_1"],
        tags: ["regen"],
        talentLevel: 25,
      },
      {
        requires: ["talent:special_bonus_unique_lich_4"],
        tags: ["quantity"],
        talentLevel: 20,
      },
    ],
    events: [
      {
        target: "structure",
        phase: "activation",
        tags: ["mitigate"],
        buildings: ["defend"],
      },
      { target: "ally", phase: "activation", tags: ["mitigate", "friendly"] },
      { target: "hero", phase: "hit", tags: ["slow", "dot", "area"] },
    ],
  },
  lich_ice_spire: {
    tags: ["slow", "area", "zone", "carrier"],
    requires: ["shard"],
  },
  lich_sinister_gaze: {
    tags: ["force", "burn", "channel"],
    branches: [{ tags: ["area", "modify"], requires: ["scepter"] }],
  },
  life_stealer_assimilate: "unverified",
  life_stealer_consume: { parent: "life_stealer_infest" },
  life_stealer_feast: { tags: ["percentage", "onHit", "heal", "permanent"] },
  life_stealer_ghoul_frenzy: { tags: ["attackSpeed"] },
  life_stealer_infest: {
    tags: ["conceal", "regen", "dominate", "hit", "dispel"],
    branches: [
      {
        tags: ["strike", "regen", "castRange", "cooldown"],
        requires: ["scepter"],
      },
      { tags: ["dot"], requires: ["shard"] },
    ],
  },
  life_stealer_open_wounds: {
    tags: ["slow", "lifesteal", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_lifestealer_4"],
        tags: ["attackSpeed"],
        talentLevel: 15,
      },
    ],
  },
  life_stealer_rage: {
    tags: ["debuffImmunity", "resistance", "haste", "dispel"],
  },
  lina_dragon_slave: {
    tags: ["hit", "area"],
    wave: true,
    strength: {
      damage: {
        field: "dragon_slave_damage",
        hit: "只计一名命中者",
        values: [65, 125, 185, 245],
      },
    },
  },
  lina_fiery_soul: { tags: ["attackSpeed", "haste", "trigger"] },
  lina_flame_cloak: {
    tags: ["terrain", "spellAmp", "resistance", "stack"],
    requires: ["scepter"],
  },
  lina_laguna_blade: {
    tags: ["hit"],
    branches: [{ tags: ["stack", "linked"], requires: ["shard"] }],
  },
  lina_light_strike_array: {
    tags: ["stun", "hit", "area"],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
    strength: {
      stun: {
        field: "light_strike_array_stun_duration",
        hit: "延迟结束时仍在范围内",
        values: [1.2, 1.6, 2, 2.4],
        cooldown: [13, 11, 9, 7],
        mana: [100, 110, 120, 130],
      },
      damage: {
        field: "light_strike_array_damage",
        hit: "延迟结束时仍在范围内",
        values: [80, 125, 170, 215],
      },
    },
  },
  lina_slow_burn: {
    tags: ["dot", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_lina_crit_debuff"],
        tags: ["crit"],
        talentLevel: 25,
      },
    ],
  },
  lion_finger_of_death: {
    tags: ["hit", "permanent", "buffAttack", "haste", "cleave", "trigger"],
    wave: true,
    branches: [{ tags: ["area", "cleave", "extend"], requires: ["scepter"] }],
  },
  lion_impale: {
    tags: ["stun", "hit", "lift", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_lion_10"],
        tags: ["widen"],
        talentLevel: 20,
      },
    ],
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "lift", "area"] },
      { target: "hero", phase: "impact", tags: ["hit"] },
    ],
    strength: {
      stun: {
        field: "duration",
        hit: "按眩晕字段，不加滞空",
        values: [1.3, 1.6, 1.9, 2.2],
        cooldown: [14, 13, 12, 11],
        mana: [90, 110, 130, 150],
      },
      damage: {
        field: "damage",
        hit: "按眩晕字段，不加滞空",
        values: [105, 170, 235, 300],
      },
    },
  },
  lion_mana_drain: {
    tags: ["burn", "mana", "slow", "haste", "either", "channel"],
    branches: [
      {
        tags: ["multiple", "debuffImmunity", "resistance"],
        requires: ["shard"],
      },
    ],
  },
  lion_to_hell_and_back: { tags: ["casting", "spellAmp", "trigger"] },
  lion_voodoo: { tags: ["hex"] },
  lone_druid_entangle: {
    tags: ["root", "dot", "trigger"],
    branches: [{ tags: ["widen", "quantity"], requires: ["scepter"] }],
    strength: {
      root: {
        field: "entangle_duration",
        hit: "层数达到触发条件",
        values: [1.2, 1.6, 2, 2.4],
      },
    },
  },
  lone_druid_savage_roar: {
    tags: ["fear", "area"],
    branches: [
      {
        tags: ["dispel", "haste", "attackSpeed", "friendly", "area"],
        requires: ["shard"],
      },
    ],
  },
  lone_druid_spirit_bear: {
    tags: ["summon", "item", "cost", "linked"],
    buildings: ["units"],
  },
  lone_druid_spirit_bear_fetch: {
    tags: ["pull", "relocate", "dot", "root", "either"],
    requires: ["shard"],
    needs: "lone_druid_spirit_bear",
    carrier: "bear",
  },
  lone_druid_spirit_link: { tags: ["lifesteal", "haste"] },
  lone_druid_true_form: {
    tags: ["transform", "armor", "toughness", "attack"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_lone_druid_8"],
        tags: ["resistance"],
        talentLevel: 25,
      },
    ],
  },
  luna_eclipse: {
    tags: ["multiHit", "dayNight", "area", "linked"],
    branches: [{ tags: ["quantity", "friendly"], requires: ["scepter"] }],
    note: "月蚀使用月光伤害，但不继承眩晕。",
  },
  luna_lucent_beam: {
    tags: ["hit", "stun"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_luna_5"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "直接施放，不由月蚀触发",
        values: [0.6, 0.6, 0.6, 0.6],
        cooldown: [9, 8, 7, 6],
        mana: [90, 100, 110, 120],
      },
      damage: {
        field: "beam_damage",
        hit: "直接施放，不由月蚀触发",
        values: [75, 150, 225, 300],
      },
    },
  },
  luna_lunar_blessing: {
    tags: ["attack", "vision", "friendly", "aura", "time", "global"],
  },
  luna_lunar_orbit: {
    tags: ["multiHit", "area"],
    branches: [{ tags: ["haste", "mitigate"], requires: ["shard"] }],
  },
  luna_moon_glaive: { tags: ["bounce", "multiple"] },
  lycan_apex_predator: { tags: ["buffUnit", "trigger"] },
  lycan_feral_impulse: { tags: ["attack", "regen", "buffUnit"] },
  lycan_howl: { tags: ["armorLoss", "weaken", "area", "time"] },
  lycan_shapeshift: {
    tags: ["transform", "haste", "crit", "vision", "resistance"],
  },
  lycan_summon_wolves: {
    tags: ["summon", "invisible", "dot", "attackSlow", "scales", "chance"],
    branches: [
      {
        tags: ["quantity", "phase", "evade", "haste", "attackSpeed", "grant"],
        requires: ["shard"],
      },
    ],
  },
  lycan_wolf_bite: {
    tags: ["grant", "transform", "friendly", "lifesteal"],
    requires: ["scepter"],
  },
  magnataur_empower: { tags: ["attack", "cleave", "friendly"] },
  magnataur_greater_shockwave: "unverified",
  magnataur_horn_toss: {
    tags: ["displace", "stun", "hit", "area"],
    requires: ["scepter"],
    wave: true,
  },
  magnataur_reverse_polarity: {
    tags: ["pull", "stun", "hit", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_magnus_reverse_polarity_stats"],
        tags: ["stats"],
        talentLevel: 15,
      },
    ],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
  },
  magnataur_shockwave: {
    tags: ["hit", "pull", "slow", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_magnus_2"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
    strength: {
      damage: {
        field: "shock_damage",
        hit: "只计一名命中者",
        values: [75, 150, 225, 300],
      },
    },
  },
  magnataur_skewer: {
    tags: ["dash", "pull", "hit", "slow"],
    branches: [{ tags: ["hit", "trees"], requires: ["shard"] }],
  },
  magnataur_solid_core: { tags: ["resistance"] },
  magnus_strength_of_joelrak: "unverified",
  marci_bodyguard: {
    tags: ["barrier", "attack", "lifesteal", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_marci_guardian_strong_dispel"],
        tags: ["dispel"],
        talentLevel: 25,
      },
    ],
  },
  marci_companion_run: {
    tags: ["jump", "stun", "hit", "relocate", "haste", "area", "friendly"],
    branches: [{ tags: ["either", "haste"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "activation", tags: ["haste", "friendly"] },
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
    strength: {
      stun: {
        field: "debuff_duration",
        hit: "需友军借力，按落点计算",
        values: [0.8, 1.1, 1.4, 1.7],
        cooldown: [24, 20, 16, 12],
        mana: [70, 80, 90, 100],
      },
      damage: {
        field: "impact_damage",
        hit: "需友军借力，按落点计算",
        values: [75, 150, 225, 300],
      },
    },
  },
  marci_grapple: {
    tags: ["displace", "relocate", "hit", "slow", "either"],
    events: [
      { target: "hero", phase: "impact", tags: ["hit", "slow"] },
      { target: "ally", phase: "activation", tags: ["relocate"] },
    ],
  },
  marci_special_delivery: { tags: ["item", "teleport"] },
  marci_unleash: {
    tags: ["attackSpeed", "attackSlow", "slow", "multiHit"],
    branches: [
      { tags: ["dispel", "silence", "cooldown"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_marci_unleash_extend_duration"],
        tags: ["extend"],
        talentLevel: 25,
      },
    ],
  },
  mars_arena_of_blood: {
    tags: ["block", "push", "damageBlock", "area", "zone"],
    branches: [
      {
        tags: ["cooldown", "extend", "heal", "mana", "attack", "friendly"],
        requires: ["scepter"],
      },
      {
        requires: ["talent:special_bonus_unique_mars_arena_of_blood_hp_regen"],
        tags: ["regen"],
        talentLevel: 25,
      },
    ],
  },
  mars_bulwark: { tags: ["mitigate", "redirect"] },
  mars_dauntless: { tags: ["regen", "trigger"] },
  mars_gods_rebuke: { tags: ["crit", "push", "area"], wave: true },
  mars_spear: {
    tags: ["push", "stun", "hit", "trees", "trigger"],
    buildings: ["collide"],
    branches: [
      { tags: ["multiple", "dot", "zone", "slow"], requires: ["shard"] },
    ],
  },
  medusa_cold_blooded: {
    tags: ["stone", "retaliate", "trigger"],
    requires: ["shard"],
  },
  medusa_gorgon_grasp: {
    tags: ["root", "hit", "dot", "reveal", "area"],
    events: [
      { target: "hero", phase: "hit", tags: ["root", "hit", "reveal", "area"] },
    ],
    strength: {
      root: {
        field: "duration",
        hit: "一轮箭命中",
        values: [0.8, 1.2, 1.6, 2],
      },
    },
  },
  medusa_mana_shield: { tags: ["barrier", "mitigate", "cost"] },
  medusa_mystic_snake: { tags: ["bounce", "hit", "mana"], wave: true },
  medusa_split_shot: {
    tags: ["buffAttack", "multiple"],
    branches: [{ tags: ["multiple", "buffAttack"], requires: ["scepter"] }],
  },
  medusa_stone_gaze: {
    tags: ["stone", "attackSlow", "slow", "amplify", "stun", "area", "trigger"],
  },
  meepo_divided_we_stand: { tags: ["clone"] },
  meepo_earthbind: {
    tags: ["root", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_meepo_4"],
        tags: ["accuracy"],
        talentLevel: 20,
      },
    ],
    strength: {
      root: { field: "duration", hit: "一张网命中", values: [2, 2, 2, 2] },
    },
  },
  meepo_geomancy: { tags: ["stack", "regen", "haste", "slow", "trigger"] },
  meepo_megameepo: {
    tags: ["transform", "stats", "linked"],
    requires: ["scepter"],
  },
  meepo_megameepo_fling: {
    tags: ["relocate", "slow", "hit", "area"],
    requires: ["scepter"],
    needs: "meepo_megameepo",
    wave: true,
    note: "仅在超大米波形态下可用。",
  },
  meepo_petrify: {
    tags: ["invulnerable", "dispel", "heal"],
    requires: ["shard"],
  },
  meepo_poof: { tags: ["teleport", "hit", "area", "channel"] },
  meepo_ransack: { tags: ["onHit", "heal"] },
  mirana_arrow: {
    tags: ["stun", "hit", "trigger"],
    branches: [{ tags: ["multiHit", "linked"], requires: ["scepter"] }],
  },
  mirana_celestial_quiver: {
    tags: ["onHit", "trigger"],
    branches: [{ tags: ["quantity"], requires: ["shard"] }],
  },
  mirana_invis: {
    tags: ["invisible", "attack", "global", "friendly"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_mirana_5"],
        tags: ["evade"],
        talentLevel: 15,
      },
    ],
  },
  mirana_leap: {
    tags: ["jump", "attackSpeed", "haste"],
    branches: [{ tags: ["quantity"], requires: ["shard"] }],
  },
  mirana_starfall: { tags: ["hit", "multiHit", "area"] },
  monkey_king_boundless_strike: {
    tags: ["stun", "strike", "area"],
    wave: true,
    branches: [{ tags: ["jump", "slow", "linked"], requires: ["shard"] }],
    events: [
      { target: "hero", phase: "hit", tags: ["strike", "stun", "area"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "沿线只计一个目标",
        values: [0.7, 0.9, 1.1, 1.3],
        cooldown: [24, 21, 18, 15],
        mana: [85, 90, 95, 100],
      },
    },
  },
  monkey_king_jingu_mastery: {
    tags: ["attack", "lifesteal", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_monkey_king_3"],
        tags: ["undispellable"],
        talentLevel: 20,
      },
    ],
  },
  monkey_king_mischief: { tags: ["disguise"] },
  monkey_king_primal_spring: {
    tags: ["jump", "hit", "slow", "area", "channel"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_monkey_king_8"],
        tags: ["cooldown"],
        talentLevel: 15,
      },
    ],
  },
  monkey_king_primal_spring_early: { parent: "monkey_king_primal_spring" },
  monkey_king_transfiguration: {
    tags: ["disguise", "invulnerable", "move", "linked"],
    needs: "monkey_king_mischief",
  },
  monkey_king_tree_dance: { tags: ["jump", "trees", "cost", "linked"] },
  monkey_king_untransform: { parent: "monkey_king_mischief" },
  monkey_king_wukongs_command: {
    tags: ["summon", "armor", "disguise", "zone"],
    branches: [
      {
        tags: ["summon", "building", "trigger"],
        requires: ["scepter"],
        buildings: ["units"],
      },
    ],
  },
  morphling_adaptive_strike_agi: { tags: ["stun", "push", "hit", "trigger"] },
  morphling_ebb_and_flow: {
    tags: ["castRange", "range", "haste", "resistance"],
  },
  morphling_morph_agi: {
    tags: ["stats"],
    branches: [{ tags: ["modify", "discount"], requires: ["shard"] }],
  },
  morphling_morph_replicate: { parent: "morphling_replicate" },
  morphling_morph_str: {
    tags: ["stats"],
    branches: [{ tags: ["modify", "discount"], requires: ["shard"] }],
  },
  morphling_replicate: {
    tags: ["learn", "transform", "stats"],
    branches: [{ tags: ["illusion", "grant", "swap"], requires: ["scepter"] }],
  },
  morphling_waveform: { tags: ["move", "hit", "invulnerable", "area"] },
  muerta_dead_shot: {
    tags: ["fear", "bounce", "hit", "slow", "trees"],
    wave: true,
    branches: [
      { tags: ["widen", "multiple"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_muerta_dead_shot_charges"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  muerta_grave_visitation: "unverified",
  muerta_gunslinger: { tags: ["strike", "chance"], buildings: ["attacks"] },
  muerta_pierce_the_veil: {
    tags: ["transform", "ethereal", "attack", "phase", "dispel"],
  },
  muerta_spectral_slug: {
    tags: ["push", "hit", "ethereal"],
    requires: ["shard"],
  },
  muerta_supernatural: { tags: ["persistent", "spellAmp"] },
  muerta_the_calling: {
    tags: ["silence", "slow", "hit", "area", "zone"],
    strength: {
      silence: {
        field: "silence_duration",
        hit: "只计一次幽魂接触",
        values: [1.5, 2, 2.5, 3],
      },
    },
  },
  naga_siren_crit: "unverified",
  naga_siren_eelskin: { tags: ["evade"] },
  naga_siren_ensnare: {
    tags: ["root", "interrupt"],
    branches: [{ tags: ["castRange", "breakPassive"], requires: ["scepter"] }],
    strength: {
      root: {
        field: "duration",
        hit: "仅主目标",
        values: [2.75, 3.5, 4.25, 5],
      },
    },
  },
  naga_siren_mirror_image: { tags: ["illusion", "dispel"] },
  naga_siren_reel_in: {
    tags: ["pull", "channel", "linked"],
    needs: "naga_siren_ensnare",
    branches: [{ tags: ["enhance"], requires: ["scepter"] }],
  },
  naga_siren_rip_tide: { tags: ["onHit", "armorLoss", "trigger"] },
  naga_siren_song_of_the_siren: {
    tags: ["restrict", "area", "zone"],
    branches: [{ tags: ["friendly", "heal", "mana"], requires: ["shard"] }],
  },
  naga_siren_song_of_the_siren_cancel: {
    parent: "naga_siren_song_of_the_siren",
  },
  necrolyte_death_pulse: {
    tags: ["hit", "heal", "area", "either"],
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "area"] },
      { target: "hero", phase: "hit", tags: ["hit", "area"] },
    ],
    strength: {
      heal: { field: "heal", hit: "仅计一个友军", values: [70, 90, 110, 130] },
      damage: {
        field: "AbilityDamage",
        hit: "只计一名命中者",
        values: [100, 160, 220, 280],
      },
    },
  },
  necrolyte_death_seeker: {
    tags: ["move", "hit", "heal", "area"],
    requires: ["shard"],
    wave: true,
  },
  necrolyte_ghost_shroud: { tags: ["ethereal", "slow", "cost"] },
  necrolyte_heartstopper_aura: {
    tags: ["dot", "percentage", "aura"],
    branches: [{ tags: ["enhance"], requires: ["scepter"] }],
  },
  necrolyte_reapers_scythe: { tags: ["percentage", "stun", "permanent"] },
  necrolyte_sadist: { tags: ["regen", "mana", "trigger"] },
  nevermore_dark_lord: { tags: ["armorLoss", "aura"] },
  nevermore_frenzy: {
    tags: ["attackSpeed", "haste", "resource"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_nevermore_frenzy_castspeed"],
        tags: ["casting"],
        talentLevel: 25,
      },
    ],
  },
  nevermore_necromastery: { tags: ["persistent", "attack"] },
  nevermore_requiem: {
    tags: ["hit", "fear", "slow", "magicLoss", "area"],
    branches: [
      { tags: ["cooldown", "heal", "multiHit"], requires: ["scepter"] },
    ],
  },
  nevermore_shadowraze1: {
    tags: ["hit", "area", "trigger"],
    branches: [
      { tags: ["cooldown", "slow"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_nevermore_raze_procsattacks"],
        tags: ["strike"],
        talentLevel: 25,
      },
    ],
  },
  nevermore_shadowraze2: {
    tags: ["hit", "area", "trigger"],
    branches: [
      { tags: ["cooldown", "slow"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_nevermore_raze_procsattacks"],
        tags: ["strike"],
        talentLevel: 25,
      },
    ],
  },
  nevermore_shadowraze3: {
    tags: ["hit", "area", "trigger"],
    branches: [
      { tags: ["cooldown", "slow"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_nevermore_raze_procsattacks"],
        tags: ["strike"],
        talentLevel: 25,
      },
    ],
  },
  night_stalker_crippling_fear: { tags: ["silence", "hit", "area", "time"] },
  night_stalker_darkness: { tags: ["dayNight", "terrain", "attack", "vision"] },
  night_stalker_hunter_in_the_night: {
    tags: ["attackSpeed", "haste", "time"],
    branches: [
      { tags: ["attackSpeed", "haste", "refresh"], requires: ["scepter"] },
      {
        requires: [
          "talent:special_bonus_unique_night_stalker_hunter_status_resist",
        ],
        tags: ["resistance"],
        talentLevel: 15,
      },
    ],
  },
  night_stalker_midnight_feast: { tags: ["heal", "mana", "consume", "time"] },
  night_stalker_void: {
    tags: ["hit", "slow", "stun", "interrupt", "time"],
    branches: [{ tags: ["area"], requires: ["shard"] }],
  },
  nyx_assassin_burrow: {
    tags: [
      "transform",
      "invisible",
      "mitigate",
      "castRange",
      "cooldown",
      "regen",
      "mana",
      "cost",
    ],
    requires: ["scepter"],
  },
  nyx_assassin_impale: {
    tags: ["stun", "hit", "lift", "area"],
    wave: true,
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "lift", "area"] },
      { target: "hero", phase: "impact", tags: ["hit"] },
    ],
    strength: {
      stun: {
        field: "duration",
        hit: "按眩晕字段，不加滞空",
        values: [1.1, 1.4, 1.7, 2],
        cooldown: [17, 15, 13, 11],
        mana: [90, 100, 110, 120],
      },
      damage: {
        field: "impale_damage",
        hit: "按眩晕字段，不加滞空",
        values: [100, 160, 220, 280],
      },
    },
  },
  nyx_assassin_jolt: { tags: ["percentage", "burn", "hit", "trigger"] },
  nyx_assassin_neuro_sting: { tags: ["burn"] },
  nyx_assassin_spiked_carapace: { tags: ["damageBlock", "retaliate", "stun"] },
  nyx_assassin_unburrow: { parent: "nyx_assassin_burrow" },
  nyx_assassin_vendetta: {
    tags: ["invisible", "haste", "onHit"],
    branches: [{ tags: ["cooldown", "haste", "terrain"], requires: ["shard"] }],
  },
  obsidian_destroyer_arcane_orb: { tags: ["onHit"] },
  obsidian_destroyer_astral_imprisonment: {
    tags: ["banish", "steal", "hit", "either"],
    branches: [
      { tags: ["area", "friendly", "untargetable"], requires: ["shard"] },
    ],
  },
  obsidian_destroyer_equilibrium: { tags: ["mana", "chance"] },
  obsidian_destroyer_objurgation: {
    tags: ["barrier", "resource"],
    branches: [
      { tags: ["barrier", "damageBlock", "dispel"], requires: ["scepter"] },
    ],
  },
  obsidian_destroyer_sanity_eclipse: { tags: ["hit", "area"] },
  ogre_magi_bloodlust: {
    tags: ["attackSpeed", "haste", "friendly"],
    buildings: ["fortify"],
    events: [
      {
        target: "structure",
        phase: "activation",
        tags: ["attackSpeed"],
        buildings: ["fortify"],
      },
      {
        target: "ally",
        phase: "activation",
        tags: ["attackSpeed", "haste", "friendly"],
      },
    ],
  },
  ogre_magi_dumb_luck: { tags: ["modify", "mana"] },
  ogre_magi_fireblast: {
    tags: ["stun", "hit"],
    branches: [
      { tags: ["cooldown", "casting"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_ogre_magi_3"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "单次命中，不计多重施法",
        values: [1.2, 1.2, 1.2, 1.2],
        cooldown: [11, 10, 9, 8],
        mana: [70, 85, 100, 115],
      },
      damage: {
        field: "fireblast_damage",
        hit: "单次命中，不计多重施法",
        values: [70, 130, 190, 250],
      },
    },
  },
  ogre_magi_ignite: { tags: ["dot", "slow", "multiple"], wave: true },
  ogre_magi_multicast: { tags: ["recast", "chance"] },
  ogre_magi_smash: {
    tags: ["barrier", "mitigate", "retaliate", "friendly"],
    requires: ["shard"],
    buildings: ["defend"],
  },
  ogre_magi_unrefined_fireblast: {
    tags: ["stun", "hit"],
    requires: ["scepter"],
  },
  omniknight_angelic_flight: "unverified",
  omniknight_degen_aura: { tags: ["slow", "aura"] },
  omniknight_guardian_angel: {
    tags: ["physicalImmunity", "friendly", "area"],
    branches: [
      {
        tags: ["global", "building", "healingAmp"],
        requires: ["scepter"],
        buildings: ["defend"],
      },
    ],
  },
  omniknight_hammer_of_purity: { tags: ["onHit", "range", "slow", "regen"] },
  omniknight_martyr: {
    tags: ["debuffImmunity", "resistance", "regen", "friendly"],
  },
  omniknight_purification: {
    tags: ["heal", "hit", "friendly", "area"],
    branches: [{ tags: ["delay", "recast"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "friendly"] },
      { target: "hero", phase: "hit", tags: ["hit", "area"] },
    ],
    strength: {
      heal: { field: "heal", hit: "仅计一个友军", values: [90, 160, 230, 300] },
    },
  },
  oracle_diviners_deck: {
    tags: [
      "grant",
      "spellAmp",
      "gold",
      "stats",
      "barrier",
      "chance",
      "healingAmp",
    ],
    requires: ["scepter"],
  },
  oracle_false_promise: { tags: ["defer", "dispel", "healingAmp", "friendly"] },
  oracle_fates_edict: {
    tags: ["disarm", "resistance", "either"],
    events: [
      { target: "ally", phase: "activation", tags: ["resistance"] },
      { target: "hero", phase: "activation", tags: ["disarm"] },
    ],
  },
  oracle_fortunes_end: {
    tags: ["root", "purge", "dispel", "hit", "channel", "either"],
    events: [
      { target: "ally", phase: "hit", tags: ["dispel"] },
      { target: "hero", phase: "hit", tags: ["root", "hit", "purge"] },
    ],
    strength: {
      root: {
        field: "maximum_purge_duration",
        hit: "蓄满后命中",
        values: [2.75, 2.75, 2.75, 2.75],
      },
      damage: {
        field: "damage",
        hit: "弹道落点命中",
        values: [100, 160, 220, 280],
      },
    },
  },
  oracle_prognosticate: { tags: ["information", "global"] },
  oracle_purifying_flames: {
    tags: ["hit", "heal", "either"],
    events: [
      { target: "ally", phase: "hit", tags: ["hit"] },
      { target: "ally", phase: "expiry", tags: ["heal"] },
      { target: "hero", phase: "hit", tags: ["hit"] },
      { target: "hero", phase: "expiry", tags: ["heal"] },
    ],
    strength: {
      damage: {
        field: "damage",
        hit: "仅计初始命中",
        values: [90, 180, 270, 360],
      },
    },
  },
  oracle_rain_of_destiny: {
    tags: ["heal", "dot", "antiHeal", "area", "either"],
    requires: ["shard"],
  },
  pangolier_fortune_favors_the_bold: { tags: ["mitigate", "trigger"] },
  pangolier_gyroshell: {
    tags: [
      "stun",
      "move",
      "debuffImmunity",
      "resistance",
      "push",
      "hit",
      "haste",
      "dispel",
      "area",
      "trees",
      "cost",
    ],
  },
  pangolier_gyroshell_stop: { parent: "pangolier_gyroshell" },
  pangolier_lucky_shot: { tags: ["attackSlow", "armorLoss", "chance"] },
  pangolier_rollup: {
    tags: ["debuffImmunity", "resistance", "stun", "hit", "trigger"],
    requires: ["shard"],
  },
  pangolier_rollup_stop: { parent: "pangolier_rollup" },
  pangolier_shield_crash: {
    tags: ["hit", "barrier", "jump", "area"],
    branches: [
      { tags: ["linked", "multiHit", "strike"], requires: ["scepter"] },
    ],
  },
  pangolier_swashbuckle: { tags: ["dash", "multiHit", "slow", "area"] },
  phantom_assassin_blur: {
    tags: ["conceal", "dodge", "haste"],
    branches: [{ tags: ["cooldown", "trigger"], requires: ["shard"] }],
  },
  phantom_assassin_coup_de_grace: { tags: ["crit", "chance"] },
  phantom_assassin_fan_of_knives: {
    tags: ["percentage", "breakPassive", "area"],
    requires: ["scepter"],
  },
  phantom_assassin_immaterial: { tags: ["evade"] },
  phantom_assassin_phantom_strike: {
    tags: ["blink", "attackSpeed", "strike", "either"],
  },
  phantom_assassin_stifling_dagger: { tags: ["hit", "slow"] },
  phantom_lancer_doppelwalk: {
    tags: ["illusion", "move", "invulnerable", "dispel"],
  },
  phantom_lancer_illusory_armaments: { tags: ["buffUnit"] },
  phantom_lancer_juxtapose: {
    tags: ["illusion", "chance"],
    branches: [
      { tags: ["invisible", "illusion", "haste"], requires: ["shard"] },
    ],
  },
  phantom_lancer_phantom_edge: {
    tags: ["dash", "haste", "evade"],
    branches: [{ tags: ["illusion", "trigger"], requires: ["scepter"] }],
  },
  phantom_lancer_spirit_lance: {
    tags: ["hit", "slow", "illusion"],
    branches: [{ tags: ["bounce", "buffUnit"], requires: ["scepter"] }],
  },
  phoenix_dying_light: { tags: ["dot", "percentage", "area"] },
  phoenix_fire_spirits: { tags: ["dot", "attackSlow", "area"] },
  phoenix_icarus_dive: { tags: ["move", "dot", "slow", "area"] },
  phoenix_icarus_dive_stop: { parent: "phoenix_icarus_dive" },
  phoenix_launch_fire_spirit: { parent: "phoenix_fire_spirits" },
  phoenix_sun_ray: {
    tags: ["dot", "heal", "area", "either", "cost"],
    branches: [{ tags: ["linked"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "channel", tags: ["heal", "area"] },
      { target: "hero", phase: "channel", tags: ["dot", "area"] },
    ],
  },
  phoenix_sun_ray_stop: { parent: "phoenix_sun_ray" },
  phoenix_sun_ray_toggle_move: { parent: "phoenix_sun_ray" },
  phoenix_supernova: {
    tags: ["revive", "dot", "stun", "refresh", "dispel", "area", "trigger"],
    branches: [
      { tags: ["toughness", "friendly", "rescue"], requires: ["scepter"] },
    ],
    events: [{ target: "hero", phase: "expiry", tags: ["stun", "area"] }],
  },
  primal_beast_colossal: { tags: ["resistance", "widen"] },
  primal_beast_onslaught: {
    tags: ["dash", "push", "stun", "hit", "charge"],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "hit", "push"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "冲撞命中，不加击退时间",
        values: [0.7, 1, 1.3, 1.6],
        cooldown: [25, 22, 19, 16],
        mana: [120, 120, 120, 120],
      },
      damage: {
        field: "knockback_damage",
        hit: "冲撞命中，不加击退时间",
        values: [75, 170, 265, 360],
      },
    },
  },
  primal_beast_onslaught_release: { parent: "primal_beast_onslaught" },
  primal_beast_pulverize: {
    tags: ["suppress", "stun", "hit", "area", "channel"],
    wave: true,
  },
  primal_beast_rock_throw: {
    tags: ["stun", "hit", "area"],
    requires: ["shard"],
    wave: true,
  },
  primal_beast_trample: {
    tags: ["multiHit", "area", "trigger"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_primal_beast_trample_magic_resist",
        ],
        tags: ["resistance"],
        talentLevel: 10,
      },
    ],
  },
  primal_beast_uproar: {
    tags: ["attack", "armor", "slow", "area", "trigger"],
    branches: [
      { tags: ["multiHit", "breakPassive", "area"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_primal_beast_roar_dispells"],
        tags: ["dispel"],
        talentLevel: 20,
      },
    ],
  },
  puck_dream_coil: {
    tags: ["leash", "hit", "stun", "area", "trigger"],
    branches: [{ tags: ["strike", "multiple"], requires: ["scepter"] }],
  },
  puck_ethereal_jaunt: { tags: ["blink", "linked"] },
  puck_illusory_orb: { tags: ["hit", "area", "linked"] },
  puck_phase_shift: {
    tags: ["invulnerable", "channel"],
    branches: [{ tags: ["strike", "onHit", "area"], requires: ["shard"] }],
  },
  puck_puckish: { tags: ["heal", "mana", "trigger"] },
  puck_waning_rift: {
    tags: ["silence", "move", "hit", "area"],
    events: [
      { target: "hero", phase: "hit", tags: ["silence", "hit", "area"] },
    ],
    strength: {
      silence: {
        field: "silence_duration",
        hit: "只计一名命中者",
        values: [2, 2.5, 3, 3.5],
      },
      damage: {
        field: "damage",
        hit: "只计一名命中者",
        values: [60, 120, 180, 240],
      },
    },
  },
  pudge_dismember: { tags: ["suppress", "dot", "heal", "pull", "channel"] },
  pudge_flesh_heap: { tags: ["damageBlock"] },
  pudge_innate_graft_flesh: { tags: ["permanent", "toughness"] },
  pudge_meat_hook: {
    tags: ["pull", "hit", "relocate", "either"],
    branches: [{ tags: ["hit", "cooldown"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["relocate"] },
      { target: "hero", phase: "hit", tags: ["pull", "hit"] },
    ],
  },
  pudge_rot: {
    tags: ["dot", "slow", "area", "cost"],
    branches: [{ tags: ["widen", "antiHeal"], requires: ["scepter"] }],
  },
  pugna_decrepify: {
    tags: ["disarm", "amplify", "ethereal", "healingAmp", "either", "slow"],
    events: [
      {
        target: "hero",
        phase: "activation",
        tags: ["disarm", "amplify", "ethereal"],
      },
      {
        target: "ally",
        phase: "activation",
        tags: ["disarm", "ethereal", "healingAmp"],
      },
    ],
  },
  pugna_life_drain: {
    tags: ["dot", "heal", "vision", "channel", "either"],
    branches: [
      { tags: ["cooldown", "weaken", "spellAmp"], requires: ["scepter"] },
      { tags: ["multiple", "linked"], requires: ["shard"] },
    ],
  },
  pugna_nether_blast: {
    tags: ["hit", "area", "delay"],
    buildings: ["direct"],
    events: [
      {
        target: "structure",
        phase: "impact",
        tags: ["hit", "area"],
        buildings: ["direct"],
      },
      { target: "hero", phase: "impact", tags: ["hit", "area"] },
    ],
    strength: {
      damage: {
        field: "blast_damage",
        hit: "延迟结束时仍在范围内",
        values: [95, 170, 245, 320],
      },
      structure: {
        field: "blast_damage",
        hit: "延迟结束时建筑在范围内",
        values: [95, 170, 245, 320],
        buildingPct: 65,
        buildingField: "structure_damage_mod",
      },
    },
  },
  pugna_nether_ward: {
    tags: ["punish", "zone", "carrier"],
    branches: [{ tags: ["castRange"], requires: ["shard"] }],
  },
  pugna_oblivion_savant: { tags: ["modify", "permanent", "spellAmp"] },
  queenofpain_blink: {
    tags: ["blink"],
    branches: [{ tags: ["area", "hit", "silence"], requires: ["shard"] }],
  },
  queenofpain_scream_of_pain: {
    tags: ["hit", "area", "cost"],
    strength: {
      damage: {
        field: "damage",
        hit: "只计一名命中者",
        values: [90, 175, 260, 345],
      },
    },
  },
  queenofpain_shadow_strike: {
    tags: ["dot", "hit", "slow"],
    branches: [
      { tags: ["area", "hit", "linked"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_queen_of_pain_1"],
        tags: ["attackSpeed"],
        talentLevel: 10,
      },
    ],
  },
  queenofpain_sonic_wave: { tags: ["hit", "push", "area"] },
  queenofpain_succubus: { tags: ["lifesteal"] },
  rattletrap_armor_power: { tags: ["spellAmp", "permanent", "armor", "item"] },
  rattletrap_battery_assault: { tags: ["stun", "multiHit", "area"] },
  rattletrap_hookshot: { tags: ["dash", "stun", "hit", "area"] },
  rattletrap_jetpack: {
    tags: ["terrain", "vision", "haste", "cost"],
    requires: ["shard"],
  },
  rattletrap_jetpack_toggle: { parent: "rattletrap_jetpack" },
  rattletrap_overclocking: {
    tags: ["modify", "spellAmp", "cost"],
    requires: ["scepter"],
  },
  rattletrap_power_cogs: { tags: ["block", "push", "burn", "area"] },
  rattletrap_rocket_flare: {
    tags: ["vision", "hit", "slow", "area", "global"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_clockwerk_4"],
        tags: ["trueSight"],
        talentLevel: 20,
      },
      {
        requires: [
          "talent:special_bonus_unique_clockwerk_rocket_flare_charges",
        ],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  razor_eye_of_the_storm: {
    tags: ["multiHit", "armorLoss", "multiple"],
    branches: [
      {
        tags: ["multiple", "building"],
        requires: ["scepter"],
        buildings: ["direct"],
      },
    ],
  },
  razor_plasma_field: {
    tags: ["hit", "slow", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_razor_plasmafield_second_ring"],
        tags: ["recast"],
        talentLevel: 25,
      },
    ],
  },
  razor_static_link: { tags: ["steal", "attack", "weaken"] },
  razor_storm_surge: {
    tags: ["retaliate", "slow", "multiple", "trigger"],
    branches: [{ tags: ["cooldown", "chance", "area"], requires: ["shard"] }],
  },
  razor_unstable_current: { tags: ["haste"] },
  riki_backstab: { tags: ["invisible", "xp"] },
  riki_blink_strike: { tags: ["blink", "slow", "strike"] },
  riki_innate_backstab: { tags: ["onHit", "trigger"] },
  riki_poison_dart: "unverified",
  riki_smoke_screen: {
    tags: ["silence", "blind", "area", "zone"],
    branches: [{ tags: ["armorLoss", "restrict"], requires: ["shard"] }],
  },
  riki_tricks_of_the_trade: {
    tags: ["strike", "multiHit", "channel", "multiple"],
    branches: [
      { tags: ["friendly", "castRange", "haste"], requires: ["scepter"] },
    ],
  },
  ringmaster_dark_carnival_souvenirs: { tags: ["item", "trigger"] },
  ringmaster_empty_souvenir: "slot",
  ringmaster_funhouse_mirror: {
    tags: ["illusion"],
    needs: "ringmaster_dark_carnival_souvenirs",
  },
  ringmaster_impalement: {
    tags: ["hit", "dot", "slow", "percentage"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_ringmaster_dagger_penetrates"],
        tags: ["modify"],
        talentLevel: 15,
      },
    ],
  },
  ringmaster_spotlight: {
    tags: ["reveal", "blind", "area"],
    requires: ["shard"],
  },
  ringmaster_strongman_tonic: {
    tags: ["stats", "friendly"],
    needs: "ringmaster_dark_carnival_souvenirs",
  },
  ringmaster_summon_unicycle: {
    tags: ["haste"],
    needs: "ringmaster_dark_carnival_souvenirs",
  },
  ringmaster_tame_the_beasts: {
    tags: ["fear", "hit", "area", "channel"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_ringmaster_whip_debuff_immunity",
        ],
        tags: ["debuffImmunity"],
        talentLevel: 15,
      },
    ],
  },
  ringmaster_tame_the_beasts_crack: { parent: "ringmaster_tame_the_beasts" },
  ringmaster_the_box: {
    tags: ["rescue", "resistance", "haste", "phase", "friendly"],
    branches: [
      { tags: ["quantity", "hit", "linked"], requires: ["scepter"] },
      {
        requires: [
          "talent:special_bonus_unique_ringmaster_the_box_strong_dispel_and_flying",
        ],
        tags: ["dispel", "terrain"],
        talentLevel: 25,
      },
    ],
  },
  ringmaster_wheel: { tags: ["force", "push", "dot", "slow", "zone", "area"] },
  ringmaster_whoopee_cushion: {
    tags: ["move", "slow", "area"],
    needs: "ringmaster_dark_carnival_souvenirs",
  },
  rubick_arcane_supremacy: { tags: ["castRange", "spellAmp"] },
  rubick_curiosity: { tags: ["persistent", "permanent", "widen", "attack"] },
  rubick_empty1: "slot",
  rubick_empty2: "slot",
  rubick_fade_bolt: {
    tags: ["bounce", "hit", "weaken"],
    wave: true,
    strength: {
      damage: { field: "damage", hit: "仅主目标", values: [85, 165, 245, 325] },
    },
  },
  rubick_hidden1: "slot",
  rubick_hidden2: "slot",
  rubick_hidden3: "slot",
  rubick_hidden4: "slot",
  rubick_hidden5: "slot",
  rubick_spell_steal: {
    tags: ["learn"],
    branches: [
      { tags: ["quantity", "castRange", "learn"], requires: ["scepter"] },
      { tags: ["modify"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_rubick_5"],
        tags: ["spellAmp"],
        talentLevel: 25,
      },
      {
        requires: ["talent:special_bonus_unique_rubick_6"],
        tags: ["discount"],
        talentLevel: 15,
      },
    ],
  },
  rubick_telekinesis: {
    tags: ["displace", "stun", "area"],
    branches: [
      { tags: ["move", "relocate", "friendly"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_rubick_8"],
        tags: ["hit"],
        wave: true,
        talentLevel: 20,
      },
    ],
  },
  rubick_telekinesis_land: { parent: "rubick_telekinesis" },
  rubick_telekinesis_land_self: { parent: "rubick_telekinesis" },
  sandking_burrowstrike: {
    tags: ["stun", "move", "hit", "area"],
    wave: true,
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
    strength: {
      stun: {
        field: "burrow_duration",
        hit: "掘地路径命中",
        values: [1.2, 1.4, 1.6, 1.8],
        cooldown: [14, 13, 12, 11],
        mana: [100, 110, 120, 130],
      },
      damage: {
        field: "AbilityDamage",
        hit: "掘地路径命中",
        values: [80, 150, 220, 290],
      },
    },
  },
  sandking_caustic_finale: { tags: ["hit", "percentage", "area", "trigger"] },
  sandking_epicenter: {
    tags: ["multiHit", "slow", "area"],
    branches: [
      { tags: ["multiHit", "linked"], requires: ["scepter"] },
      { tags: ["trigger"], requires: ["shard"] },
    ],
  },
  sandking_sand_storm: {
    tags: ["dot", "invisible", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_sand_king_4"],
        tags: ["slow", "blind"],
        talentLevel: 25,
      },
    ],
  },
  sandking_scorpion_strike: {
    tags: ["strike", "hit", "slow", "area"],
    wave: true,
  },
  shadow_demon_demonic_cleanse: {
    tags: ["dispel", "heal", "friendly"],
    requires: ["shard"],
  },
  shadow_demon_demonic_purge: {
    tags: ["purge", "slow", "hit"],
    branches: [
      { tags: ["breakPassive", "quantity"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_shadow_demon_purge_poison"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  shadow_demon_disruption: {
    tags: ["banish", "illusion", "either"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_shadow_demon_7"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  shadow_demon_disseminate: {
    tags: ["hit", "area", "trigger", "either"],
    wave: true,
  },
  shadow_demon_menace: { tags: ["amplify"] },
  shadow_demon_shadow_poison: { tags: ["hit", "area", "delay"] },
  shadow_demon_shadow_poison_release: { parent: "shadow_demon_shadow_poison" },
  shadow_shaman_ether_shock: { tags: ["hit", "multiple"], wave: true },
  shadow_shaman_fowl_play: {
    tags: ["survive", "dispel", "mitigate", "disguise", "trigger"],
  },
  shadow_shaman_mass_serpent_ward: {
    tags: ["ward"],
    buildings: ["units"],
    note: "守卫可攻击建筑。说明中的承伤系数不用于计算拆塔伤害。",
  },
  shadow_shaman_serpentine: "unverified",
  shadow_shaman_shackles: {
    tags: ["suppress", "dot", "heal", "channel"],
    branches: [
      {
        tags: ["castRange", "area", "multiHit", "linked"],
        requires: ["scepter"],
      },
    ],
  },
  shadow_shaman_urnaconda: {
    tags: ["ward", "hit", "area"],
    requires: ["shard"],
  },
  shadow_shaman_voodoo: {
    tags: ["hex"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_shadow_shaman_7"],
        tags: ["breakPassive"],
        talentLevel: 15,
      },
    ],
  },
  shredder_chakram: { tags: ["dot", "slow", "zone", "area", "cost"] },
  shredder_exposure_therapy: {
    tags: ["mana", "trees"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_timbersaw_exposure_therapy_health",
        ],
        tags: ["heal"],
        talentLevel: 20,
      },
    ],
  },
  shredder_flamethrower: {
    tags: ["dot", "slow", "area"],
    requires: ["shard"],
    wave: true,
    buildings: ["direct"],
  },
  shredder_reactive_armor: {
    tags: ["armor", "regen", "trigger"],
    branches: [{ tags: ["barrier", "stack"], requires: ["scepter"] }],
  },
  shredder_return_chakram: { parent: "shredder_chakram" },
  shredder_timber_chain: { tags: ["move", "hit", "trees"] },
  shredder_whirling_death: { tags: ["hit", "attributeLoss", "area", "trees"] },
  silencer_brain_drain: {
    tags: ["permanent", "steal", "mitigate", "spellAmp"],
  },
  silencer_curse_of_the_silent: { tags: ["dot", "slow", "punish", "area"] },
  silencer_glaives_of_wisdom: {
    tags: ["onHit", "steal"],
    branches: [{ tags: ["bounce", "steal"], requires: ["shard"] }],
  },
  silencer_global_silence: {
    tags: ["silence", "global"],
    branches: [{ tags: ["dot", "slow", "linked"], requires: ["scepter"] }],
  },
  silencer_last_word: {
    tags: ["silence", "hit", "vision", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_silencer_4"],
        tags: ["area", "widen"],
        talentLevel: 20,
      },
    ],
    strength: {
      silence: { field: "duration", hit: "诅咒成功触发", values: [3, 4, 5, 6] },
    },
  },
  skeleton_king_bone_guard: {
    tags: ["summon", "revive", "resource"],
    buildings: ["units"],
  },
  skeleton_king_hellfire_blast: {
    tags: ["stun", "hit", "dot", "slow"],
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "hit"] },
      { target: "hero", phase: "expiry", tags: ["dot", "slow"] },
    ],
    strength: {
      stun: {
        field: "blast_stun_duration",
        hit: "不叠加后续减速时间",
        values: [1, 1.2, 1.4, 1.6],
        cooldown: [14, 12, 10, 8],
        mana: [95, 110, 125, 140],
      },
      damage: {
        field: "damage",
        hit: "仅计初始命中",
        values: [80, 100, 120, 140],
      },
    },
  },
  skeleton_king_mortal_strike: {
    tags: ["onHit"],
    branches: [{ tags: ["delay", "hit", "onHit"], requires: ["shard"] }],
  },
  skeleton_king_reincarnation: {
    tags: ["revive", "slow", "summon", "area"],
    branches: [
      { tags: ["cooldown"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_wraith_king_4"],
        tags: ["stun", "hit", "slow", "linked", "trigger"],
        target: "enemy",
        note: "复生时对 900 范围内的敌方单位发射冥火爆击。",
        talentLevel: 25,
      },
    ],
  },
  skeleton_king_spectral_blade: {
    status: "retired",
    note: "旧命石已退出，残留引用不构成授予。",
  },
  skeleton_king_vampiric_spirit: {
    tags: ["lifesteal", "survive", "terrain", "haste", "attackSpeed"],
    branches: [
      {
        tags: ["friendly", "aura", "survive", "extend"],
        requires: ["scepter"],
      },
    ],
  },
  skywrath_mage_ancient_seal: {
    tags: ["silence", "amplify"],
    branches: [{ tags: ["multiple"], requires: ["scepter"] }],
    events: [
      { target: "hero", phase: "activation", tags: ["silence", "amplify"] },
    ],
    strength: {
      silence: {
        field: "seal_duration",
        hit: "仅主目标",
        values: [3, 4, 5, 6],
      },
    },
  },
  skywrath_mage_arcane_bolt: {
    tags: ["hit"],
    branches: [{ tags: ["multiple"], requires: ["shard"] }],
  },
  skywrath_mage_concussive_shot: {
    tags: ["hit", "slow", "area"],
    branches: [
      { tags: ["multiple"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_skywrath_4"],
        tags: ["modify", "global"],
        talentLevel: 20,
      },
    ],
    strength: {
      damage: {
        field: "damage",
        hit: "目标被弹道选中",
        values: [120, 180, 240, 300],
      },
    },
  },
  skywrath_mage_mystic_flare: {
    tags: ["dot", "area", "zone"],
    branches: [{ tags: ["multiple"], requires: ["scepter"] }],
  },
  skywrath_mage_shield_of_the_scion: { tags: ["barrier", "trigger"] },
  slardar_amplify_damage: {
    tags: ["armorLoss", "trueSight", "reveal"],
    branches: [
      { tags: ["widen", "extend", "linked"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_slardar_3"],
        tags: ["undispellable"],
        talentLevel: 25,
      },
    ],
  },
  slardar_bash: { tags: ["stun", "onHit", "trigger"] },
  slardar_scepter: "unverified",
  slardar_seaborn_sentinel: {
    tags: ["haste", "regen", "attack", "armor", "trigger"],
    branches: [
      { tags: ["regen", "armor", "resistance"], requires: ["scepter"] },
    ],
  },
  slardar_slithereen_crush: {
    tags: ["stun", "hit", "slow", "area"],
    branches: [
      { tags: ["widen", "extend"], requires: ["scepter"] },
      { tags: ["armorLoss", "reveal", "linked"], requires: ["shard"] },
    ],
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "hit", "area"] },
      { target: "hero", phase: "expiry", tags: ["slow", "area"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "不加眩晕后的减速",
        values: [0.8, 0.8, 0.8, 0.8],
        cooldown: [8.5, 8, 7.5, 7],
        mana: [100, 100, 100, 100],
      },
      damage: {
        field: "crush_damage",
        hit: "不加眩晕后的减速",
        values: [75, 150, 225, 300],
      },
    },
  },
  slardar_sprint: { tags: ["haste", "phase", "resistance"] },
  slark_dark_pact: { tags: ["dispel", "hit", "area", "cost"] },
  slark_depth_shroud: {
    tags: ["conceal", "friendly", "area", "zone"],
    requires: ["shard"],
  },
  slark_essence_shift: { tags: ["steal", "stats", "permanent"] },
  slark_fish_bait: "unverified",
  slark_pounce: {
    tags: ["jump", "leash"],
    branches: [{ tags: ["quantity"], requires: ["scepter"] }],
  },
  slark_saltwater_shiv: {
    tags: ["attributeLoss", "steal", "haste", "slow", "antiHeal"],
  },
  slark_shadow_dance: { tags: ["invisible", "haste", "regen"] },
  snapfire_boomstick: { tags: ["spellAmp", "trigger"] },
  snapfire_firesnap_cookie: {
    tags: ["relocate", "jump", "stun", "hit", "area", "friendly"],
    branches: [{ tags: ["heal", "hit", "linked"], requires: ["shard"] }],
    events: [
      {
        target: "ally",
        phase: "activation",
        tags: ["relocate", "jump", "friendly"],
      },
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
    strength: {
      stun: {
        field: "impact_stun_duration",
        hit: "落点范围内的一名敌人",
        values: [1, 1.4, 1.8, 2.2],
        cooldown: [18, 17, 16, 15],
        mana: [105, 105, 105, 105],
      },
      damage: {
        field: "impact_damage",
        hit: "落点范围内的一名敌人",
        values: [60, 130, 200, 270],
      },
    },
  },
  snapfire_gobble_up: { tags: ["relocate", "friendly"], requires: ["scepter"] },
  snapfire_lil_shredder: { tags: ["multiHit", "range", "armorLoss"] },
  snapfire_mortimer_kisses: {
    tags: ["multiHit", "dot", "slow", "area"],
    wave: true,
  },
  snapfire_scatterblast: { tags: ["hit", "slow", "area"], wave: true },
  snapfire_spit_creep: {
    tags: ["stun", "relocate", "hit", "dot", "area", "linked"],
    requires: ["scepter"],
    needs: "snapfire_gobble_up",
    wave: true,
  },
  sniper_assassinate: {
    tags: ["hit", "stun", "refresh", "charge", "trigger"],
    branches: [{ tags: ["casting", "extend"], requires: ["scepter"] }],
  },
  sniper_concussive_grenade: {
    tags: ["push", "move", "hit", "disarm", "slow", "area"],
    requires: ["shard"],
    wave: true,
  },
  sniper_headshot: { tags: ["onHit", "push", "chance"] },
  sniper_keen_scope: { tags: ["onHit", "trigger"] },
  sniper_shrapnel: {
    tags: ["dot", "slow", "vision", "area", "zone"],
    note: "榴霰弹不对建筑造成伤害。",
  },
  sniper_take_aim: { tags: ["range", "vision", "buffAttack", "cost"] },
  special_bonus_agility_10: { modifies: ["stats"] },
  special_bonus_agility_12: { modifies: ["stats"] },
  special_bonus_agility_15: { modifies: ["stats"] },
  special_bonus_agility_25: { modifies: ["stats"] },
  special_bonus_agility_80: { modifies: ["stats"] },
  special_bonus_all_stats_10: { modifies: ["stats"] },
  special_bonus_all_stats_4: { modifies: ["stats"] },
  special_bonus_armor_4: { modifies: ["armor"] },
  special_bonus_armor_5: { modifies: ["armor"] },
  special_bonus_attack_base_damage_25: { modifies: ["attack"] },
  special_bonus_attack_base_damage_30: { modifies: ["attack"] },
  special_bonus_attack_base_damage_50: { modifies: ["attack"] },
  special_bonus_attack_damage_12: { modifies: ["attack"] },
  special_bonus_attack_damage_15: { modifies: ["attack"] },
  special_bonus_attack_damage_25: { modifies: ["attack"] },
  special_bonus_attack_damage_253: { modifies: ["attack"] },
  special_bonus_attack_damage_30: { modifies: ["attack"] },
  special_bonus_attack_damage_66: { modifies: ["attack"] },
  special_bonus_attack_damage_80: { modifies: ["attack"] },
  special_bonus_attack_range_175: { modifies: ["range"] },
  special_bonus_attack_range_50: { modifies: ["range"] },
  special_bonus_attack_range_75: { modifies: ["range"] },
  special_bonus_attack_speed_110: { modifies: ["attackSpeed"] },
  special_bonus_attack_speed_20: { modifies: ["attackSpeed"] },
  special_bonus_attack_speed_25: { modifies: ["attackSpeed"] },
  special_bonus_attack_speed_50: { modifies: ["attackSpeed"] },
  special_bonus_attack_speed_55: { modifies: ["attackSpeed"] },
  special_bonus_cast_range_125: { modifies: ["castRange"] },
  special_bonus_cleave_100: { modifies: ["cleave"] },
  special_bonus_evasion_15: { modifies: ["evade"] },
  special_bonus_hp_150: { modifies: ["toughness"] },
  special_bonus_hp_175: { modifies: ["toughness"] },
  special_bonus_hp_200: { modifies: ["toughness"] },
  special_bonus_hp_250: { modifies: ["toughness"] },
  special_bonus_hp_300: { modifies: ["toughness"] },
  special_bonus_hp_325: { modifies: ["toughness"] },
  special_bonus_hp_400: { modifies: ["toughness"] },
  special_bonus_hp_regen_25: { modifies: ["regen"] },
  special_bonus_hp_regen_3: { modifies: ["regen"] },
  special_bonus_hp_regen_4: { modifies: ["regen"] },
  special_bonus_intelligence_12: { modifies: ["stats"] },
  special_bonus_intelligence_15: { modifies: ["stats"] },
  special_bonus_intelligence_40: { modifies: ["stats"] },
  special_bonus_lifesteal_12: { modifies: ["lifesteal"] },
  special_bonus_magic_resistance_10: { modifies: ["resistance"] },
  special_bonus_magic_resistance_15: { modifies: ["resistance"] },
  special_bonus_mana_reduction_10: { modifies: ["discount"] },
  special_bonus_movement_speed_15: { modifies: ["haste"] },
  special_bonus_movement_speed_20: { modifies: ["haste"] },
  special_bonus_movement_speed_30: { modifies: ["haste"] },
  special_bonus_mp_200: { modifies: ["manaPool"] },
  special_bonus_mp_regen_150: { modifies: ["mana"] },
  special_bonus_mp_regen_175: { modifies: ["mana"] },
  special_bonus_night_vision_500: { modifies: ["vision"] },
  special_bonus_spell_aoe_100: { modifies: ["widen"] },
  special_bonus_spell_aoe_75: { modifies: ["widen"] },
  special_bonus_spell_lifesteal_8: { modifies: ["lifesteal"] },
  special_bonus_strength_10: { modifies: ["stats"] },
  special_bonus_strength_12: { modifies: ["stats"] },
  special_bonus_strength_15: { modifies: ["stats"] },
  special_bonus_strength_30: { modifies: ["stats"] },
  special_bonus_strength_35: { modifies: ["stats"] },
  special_bonus_strength_7: { modifies: ["stats"] },
  special_bonus_strength_8: { modifies: ["stats"] },
  special_bonus_unique_abaddon: { modifies: ["barrier"] },
  special_bonus_unique_abaddon_2: { modifies: ["hit", "heal"] },
  special_bonus_unique_abaddon_3: { modifies: ["attackSpeed"] },
  special_bonus_unique_abaddon_4: { modifies: ["widen"] },
  special_bonus_unique_abaddon_5: { modifies: ["dot"] },
  special_bonus_unique_abaddon_7: { modifies: ["regen"] },
  special_bonus_unique_abaddon_borrowed_time_cd: { modifies: ["cooldown"] },
  special_bonus_unique_abaddon_immolation: { modifies: ["dot"] },
  special_bonus_unique_alchemist: { modifies: ["widen"] },
  special_bonus_unique_alchemist_2: { modifies: ["hit"] },
  special_bonus_unique_alchemist_4: { modifies: ["regen"] },
  special_bonus_unique_alchemist_5: { modifies: ["armorLoss"] },
  special_bonus_unique_alchemist_6: { modifies: ["haste"] },
  special_bonus_unique_alchemist_7: { modifies: ["attack"] },
  special_bonus_unique_alchemist_8: { modifies: ["interval"] },
  special_bonus_unique_alchemist_weaponry_power: {
    modifies: ["slow", "weaken"],
  },
  special_bonus_unique_ancient_apparition_1: { modifies: ["widen"] },
  special_bonus_unique_ancient_apparition_2: { modifies: ["onHit"] },
  special_bonus_unique_ancient_apparition_3: { modifies: ["cooldown"] },
  special_bonus_unique_ancient_apparition_5: { modifies: ["execute"] },
  special_bonus_unique_ancient_apparition_7: { modifies: ["range"] },
  special_bonus_unique_ancient_apparition_cold_feet_distance: {
    modifies: ["enhance"],
  },
  special_bonus_unique_ancient_apparition_cold_feet_dps: { modifies: ["dot"] },
  special_bonus_unique_ancient_apparition_ice_vortex_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_antimage: { modifies: ["cooldown"] },
  special_bonus_unique_antimage_2: { modifies: ["cooldown"] },
  special_bonus_unique_antimage_3: { modifies: ["castRange"] },
  special_bonus_unique_antimage_5: { modifies: ["slow"] },
  special_bonus_unique_antimage_6: { modifies: ["hit"] },
  special_bonus_unique_antimage_8: { modifies: ["stun"] },
  special_bonus_unique_antimage_manavoid_aoe: { modifies: ["widen"] },
  special_bonus_unique_arc_warden: { modifies: ["hit"] },
  special_bonus_unique_arc_warden_3: { modifies: ["attackSpeed"] },
  special_bonus_unique_arc_warden_4: { modifies: ["slow"] },
  special_bonus_unique_arc_warden_5: { modifies: ["castRange"] },
  special_bonus_unique_arc_warden_7: { modifies: ["extend"] },
  special_bonus_unique_arc_warden_8: { modifies: ["stats"] },
  special_bonus_unique_arc_warden_9: { modifies: ["cooldown"] },
  special_bonus_unique_axe: { modifies: ["dot"] },
  special_bonus_unique_axe_2: { modifies: ["widen"] },
  special_bonus_unique_axe_4: { modifies: ["hit"] },
  special_bonus_unique_axe_5: { modifies: ["hit"] },
  special_bonus_unique_axe_7: { modifies: ["armor"] },
  special_bonus_unique_axe_8: { modifies: ["haste"] },
  special_bonus_unique_axe_culling_blade_speed_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_bane_10: { modifies: ["dot"] },
  special_bonus_unique_bane_11: { modifies: ["weaken"] },
  special_bonus_unique_bane_2: { modifies: ["hit", "heal"] },
  special_bonus_unique_bane_3: { modifies: ["extend"] },
  special_bonus_unique_bane_5: { modifies: ["cooldown"] },
  special_bonus_unique_bane_8: { modifies: ["castRange"] },
  special_bonus_unique_bane_9: { modifies: ["burn"] },
  special_bonus_unique_batrider_1: { modifies: ["extend"] },
  special_bonus_unique_batrider_2: { modifies: ["modify"] },
  special_bonus_unique_batrider_3: { modifies: ["haste"] },
  special_bonus_unique_batrider_4: { modifies: ["dot"] },
  special_bonus_unique_batrider_5: { modifies: ["cooldown"] },
  special_bonus_unique_batrider_6: { modifies: ["modify"] },
  special_bonus_unique_batrider_7: { modifies: ["slow"] },
  special_bonus_unique_batrider_smoldering_resin_ticks: {
    modifies: ["extend"],
  },
  special_bonus_unique_beastmaster_2: { modifies: ["attack"] },
  special_bonus_unique_beastmaster_4: { modifies: ["castRange"] },
  special_bonus_unique_beastmaster_5: { modifies: ["haste"] },
  special_bonus_unique_beastmaster_6: { modifies: ["toughness"] },
  special_bonus_unique_beastmaster_7: { modifies: ["cooldown"] },
  special_bonus_unique_beastmaster_9: { modifies: ["amplify"] },
  special_bonus_unique_beastmaster_wild_axe_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_bloodseeker: { modifies: ["discount"] },
  special_bonus_unique_bloodseeker_2: { modifies: ["hit"] },
  special_bonus_unique_bloodseeker_3: { modifies: ["castRange"] },
  special_bonus_unique_bloodseeker_4: { modifies: ["haste"] },
  special_bonus_unique_bloodseeker_5: { modifies: ["attackSpeed"] },
  special_bonus_unique_bloodseeker_7: { modifies: ["silence"] },
  special_bonus_unique_bounty_hunter: { modifies: ["gold"] },
  special_bonus_unique_bounty_hunter_2: { modifies: ["hit"] },
  special_bonus_unique_bounty_hunter_3: { modifies: ["gold"] },
  special_bonus_unique_bounty_hunter_5: { modifies: ["slow"] },
  special_bonus_unique_bounty_hunter_8: { modifies: ["vision"] },
  special_bonus_unique_bounty_hunter_9: { modifies: ["mitigate"] },
  special_bonus_unique_bounty_hunter_jinada_no_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_brewmaster: { modifies: ["toughness"] },
  special_bonus_unique_brewmaster_2: { modifies: ["attack"] },
  special_bonus_unique_brewmaster_4: { modifies: ["fear"] },
  special_bonus_unique_brewmaster_5: { modifies: ["hit", "extend"] },
  special_bonus_unique_brewmaster_brewed_up_duration: { modifies: ["extend"] },
  special_bonus_unique_brewmaster_drunken_brawler_stance_bonus: {
    modifies: ["enhance"],
  },
  special_bonus_unique_brewmaster_primal_split_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_bristleback: { modifies: ["enhance"] },
  special_bonus_unique_bristleback_2: { modifies: ["hit"] },
  special_bonus_unique_bristleback_3: { modifies: ["attack"] },
  special_bonus_unique_bristleback_5: { modifies: ["castRange"] },
  special_bonus_unique_bristleback_6: { modifies: ["mitigate"] },
  special_bonus_unique_broodmother_1: { modifies: ["interval"] },
  special_bonus_unique_broodmother_2: { modifies: ["onHit"] },
  special_bonus_unique_broodmother_3: { modifies: ["hit"] },
  special_bonus_unique_broodmother_4: { modifies: ["slow", "blind"] },
  special_bonus_unique_broodmother_5: { modifies: ["cooldown"] },
  special_bonus_unique_broodmother_6: { modifies: ["lifesteal"] },
  special_bonus_unique_broodmother_7: { modifies: ["toughness"] },
  special_bonus_unique_broodmother_web_speed: { modifies: ["haste"] },
  special_bonus_unique_bull_rush_movement_increase: { modifies: ["haste"] },
  special_bonus_unique_centaur_1: { modifies: ["modify"] },
  special_bonus_unique_centaur_2: { modifies: ["stun"] },
  special_bonus_unique_centaur_3: { modifies: ["retaliate"] },
  special_bonus_unique_centaur_4: { modifies: ["hit"] },
  special_bonus_unique_centaur_5: { modifies: ["cooldown"] },
  special_bonus_unique_chaos_knight: { modifies: ["modify"] },
  special_bonus_unique_chaos_knight_2: { modifies: ["pull"] },
  special_bonus_unique_chaos_knight_3: { modifies: ["stun"] },
  special_bonus_unique_chaos_knight_5: { modifies: ["crit"] },
  special_bonus_unique_chaos_knight_6: { modifies: ["lifesteal"] },
  special_bonus_unique_chaos_knight_7: { modifies: ["mitigate"] },
  special_bonus_unique_chaos_knight_8: { modifies: ["cooldown"] },
  special_bonus_unique_chen_11: { modifies: ["hit"] },
  special_bonus_unique_chen_12: { modifies: ["dispel"] },
  special_bonus_unique_chen_2: { modifies: ["heal"] },
  special_bonus_unique_chen_4: { modifies: ["toughness"] },
  special_bonus_unique_chen_5: { modifies: ["attack"] },
  special_bonus_unique_chen_8: { modifies: ["slow"] },
  special_bonus_unique_chen_divine_favor_healing: { modifies: ["healingAmp"] },
  special_bonus_unique_chen_zealot: { modifies: ["buffUnit"] },
  special_bonus_unique_clinkz_1: { modifies: ["extend"] },
  special_bonus_unique_clinkz_10: { modifies: ["cooldown"] },
  special_bonus_unique_clinkz_3: { modifies: ["buffAttack"] },
  special_bonus_unique_clinkz_4: { modifies: ["cooldown"] },
  special_bonus_unique_clinkz_7: { modifies: ["attackSpeed"] },
  special_bonus_unique_clinkz_8: { modifies: ["toughness"] },
  special_bonus_unique_clinkz_9: { modifies: ["cooldown"] },
  special_bonus_unique_clockwerk: { modifies: ["multiHit"] },
  special_bonus_unique_clockwerk_2: { modifies: ["burn"] },
  special_bonus_unique_clockwerk_3: { modifies: ["hit"] },
  special_bonus_unique_clockwerk_4: { modifies: ["trueSight"] },
  special_bonus_unique_clockwerk_5: { modifies: ["cooldown"] },
  special_bonus_unique_clockwerk_hookshot_damage: { modifies: ["hit"] },
  special_bonus_unique_clockwerk_rocket_flare_charges: {
    modifies: ["quantity"],
  },
  special_bonus_unique_crystal_maiden_1: { modifies: ["extend"] },
  special_bonus_unique_crystal_maiden_2: { modifies: ["hit"] },
  special_bonus_unique_crystal_maiden_3: { modifies: ["hit"] },
  special_bonus_unique_crystal_maiden_5: { modifies: ["cooldown"] },
  special_bonus_unique_crystal_maiden_frostbite_castrange: {
    modifies: ["castRange"],
  },
  special_bonus_unique_crystal_maiden_glacial_guard_mana_multiplier: {
    modifies: ["barrier"],
  },
  special_bonus_unique_dark_seer: { modifies: ["dot"] },
  special_bonus_unique_dark_seer_13: { modifies: ["cooldown"] },
  special_bonus_unique_dark_seer_14: { modifies: ["quantity"] },
  special_bonus_unique_dark_seer_2: { modifies: ["widen"] },
  special_bonus_unique_dark_seer_3: { modifies: ["widen"] },
  special_bonus_unique_dark_seer_5: { modifies: ["widen"] },
  special_bonus_unique_dark_seer_6: { modifies: ["cooldown"] },
  special_bonus_unique_dark_seer_7: { modifies: ["attack"] },
  special_bonus_unique_dark_willow_1: { modifies: ["extend"] },
  special_bonus_unique_dark_willow_2: { modifies: ["hit"] },
  special_bonus_unique_dark_willow_3: { modifies: ["cooldown"] },
  special_bonus_unique_dark_willow_4: { modifies: ["hit"] },
  special_bonus_unique_dark_willow_6: { modifies: ["extend"] },
  special_bonus_unique_dark_willow_7: { modifies: ["cooldown"] },
  special_bonus_unique_dark_willow_bedlam_targets: { modifies: ["quantity"] },
  special_bonus_unique_dawnbreaker_celestial_hammer_cast_range: {
    modifies: ["castRange"],
  },
  special_bonus_unique_dawnbreaker_celestial_hammer_damage: {
    modifies: ["hit"],
  },
  special_bonus_unique_dawnbreaker_celestial_hammer_targets_allies: {
    modifies: ["haste"],
  },
  special_bonus_unique_dawnbreaker_fire_wreath_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_dawnbreaker_luminosity_attack_count: {
    modifies: ["enhance"],
  },
  special_bonus_unique_dawnbreaker_luminosity_crit: { modifies: ["crit"] },
  special_bonus_unique_dawnbreaker_solar_guardian_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_dawnbreaker_solar_guardian_radius: {
    modifies: ["widen"],
  },
  special_bonus_unique_dazzle_1: { modifies: ["slow"] },
  special_bonus_unique_dazzle_2: { modifies: ["heal", "hit"] },
  special_bonus_unique_dazzle_3: { modifies: ["dot"] },
  special_bonus_unique_dazzle_4: { modifies: ["armorLoss", "armor"] },
  special_bonus_unique_dazzle_nothl_projection_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_dazzle_poison_touch_attack_range_bonus: {
    modifies: ["range"],
  },
  special_bonus_unique_dazzle_shallow_grave_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_death_prophet: { modifies: ["quantity"] },
  special_bonus_unique_death_prophet_2: { modifies: ["cooldown"] },
  special_bonus_unique_death_prophet_3: { modifies: ["dot", "heal"] },
  special_bonus_unique_death_prophet_5: { modifies: ["cooldown"] },
  special_bonus_unique_death_prophet_exorcism_duration_on_kill: {
    modifies: ["extend"],
  },
  special_bonus_unique_death_prophet_silence_aoe: { modifies: ["widen"] },
  special_bonus_unique_disruptor: { modifies: ["dot"] },
  special_bonus_unique_disruptor_4: { modifies: ["quantity"] },
  special_bonus_unique_disruptor_5: { modifies: ["extend"] },
  special_bonus_unique_disruptor_8: { modifies: ["widen"] },
  special_bonus_unique_disruptor_9: { modifies: ["hit"] },
  special_bonus_unique_disruptor_consecutive_strike_damage: {
    modifies: ["hit"],
  },
  special_bonus_unique_disruptor_thunder_strike_strikes: {
    modifies: ["quantity"],
  },
  special_bonus_unique_doom_1: { modifies: ["percentage"] },
  special_bonus_unique_doom_10: { modifies: ["mute"] },
  special_bonus_unique_doom_11: { modifies: ["modify"] },
  special_bonus_unique_doom_4: { modifies: ["stun"] },
  special_bonus_unique_doom_6: { modifies: ["haste"] },
  special_bonus_unique_doom_9: { modifies: ["cooldown"] },
  special_bonus_unique_dragon_knight: { modifies: ["regen", "armor"] },
  special_bonus_unique_dragon_knight_2: { modifies: ["stun"] },
  special_bonus_unique_dragon_knight_3: { modifies: ["cooldown"] },
  special_bonus_unique_dragon_knight_7: { modifies: ["range"] },
  special_bonus_unique_dragon_knight_9: { modifies: ["hit"] },
  special_bonus_unique_dragon_knight_wyrms_wrath_damage: {
    modifies: ["enhance"],
  },
  special_bonus_unique_drow_ranger_1: { modifies: ["hit"] },
  special_bonus_unique_drow_ranger_2: { modifies: ["quantity"] },
  special_bonus_unique_drow_ranger_3: { modifies: ["enhance"] },
  special_bonus_unique_drow_ranger_6: { modifies: ["cooldown"] },
  special_bonus_unique_drow_ranger_7: { modifies: ["discount"] },
  special_bonus_unique_drow_ranger_8: { modifies: ["quantity"] },
  special_bonus_unique_drow_ranger_gust_selfmovespeed: { modifies: ["haste"] },
  special_bonus_unique_earth_spirit: { modifies: ["hit"] },
  special_bonus_unique_earth_spirit_2: { modifies: ["modify"] },
  special_bonus_unique_earth_spirit_4: { modifies: ["move"] },
  special_bonus_unique_earth_spirit_5: { modifies: ["hit"] },
  special_bonus_unique_earth_spirit_6: { modifies: ["hit"] },
  special_bonus_unique_earth_spirit_7: { modifies: ["cooldown"] },
  special_bonus_unique_earth_spirit_8: { modifies: ["dot", "extend"] },
  special_bonus_unique_earth_spirit_rolling_boulder_stun: {
    modifies: ["stun"],
  },
  special_bonus_unique_earthshaker: { modifies: ["cooldown"] },
  special_bonus_unique_earthshaker_2: { modifies: ["hit"] },
  special_bonus_unique_earthshaker_3: { modifies: ["castRange"] },
  special_bonus_unique_earthshaker_4: { modifies: ["hit"] },
  special_bonus_unique_earthshaker_6: { modifies: ["hit"] },
  special_bonus_unique_earthshaker_echo_cd: { modifies: ["cooldown"] },
  special_bonus_unique_earthshaker_totem_damage: { modifies: ["attack"] },
  special_bonus_unique_elder_titan: { modifies: ["attack"] },
  special_bonus_unique_elder_titan_2: { modifies: ["hit"] },
  special_bonus_unique_elder_titan_3: { modifies: ["cooldown"] },
  special_bonus_unique_elder_titan_4: { modifies: ["sleep"] },
  special_bonus_unique_elder_titan_5: { modifies: ["widen"] },
  special_bonus_unique_elder_titan_bonus_spirit_speed: { modifies: ["haste"] },
  special_bonus_unique_elder_titan_momentum_attack_speed: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_ember_spirit_1: { modifies: ["barrier"] },
  special_bonus_unique_ember_spirit_2: { modifies: ["extend"] },
  special_bonus_unique_ember_spirit_3: { modifies: ["dot"] },
  special_bonus_unique_ember_spirit_4: { modifies: ["quantity"] },
  special_bonus_unique_ember_spirit_5: { modifies: ["cooldown"] },
  special_bonus_unique_ember_spirit_6: { modifies: ["hit"] },
  special_bonus_unique_ember_spirit_chains_dps: { modifies: ["dot"] },
  special_bonus_unique_enchantress_2: { modifies: ["quantity"] },
  special_bonus_unique_enchantress_3: { modifies: ["attackSlow"] },
  special_bonus_unique_enchantress_4: { modifies: ["onHit"] },
  special_bonus_unique_enchantress_5: { modifies: ["heal"] },
  special_bonus_unique_enchantress_6: { modifies: ["haste"] },
  special_bonus_unique_enchantress_enchant_armor: { modifies: ["armor"] },
  special_bonus_unique_enchantress_enchant_attackspeed: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_enchantress_enchant_health_damage: {
    modifies: ["buffUnit"],
  },
  special_bonus_unique_enigma: { modifies: ["summon"] },
  special_bonus_unique_enigma_2: { modifies: ["quantity"] },
  special_bonus_unique_enigma_3: { modifies: ["attack"] },
  special_bonus_unique_enigma_4: { modifies: ["attackSpeed"] },
  special_bonus_unique_enigma_5: { modifies: ["widen"] },
  special_bonus_unique_enigma_6: { modifies: ["dot"] },
  special_bonus_unique_enigma_9: { modifies: ["widen"] },
  special_bonus_unique_faceless_void: { modifies: ["attackSpeed"] },
  special_bonus_unique_faceless_void_2: { modifies: ["widen"] },
  special_bonus_unique_faceless_void_3: { modifies: ["hit"] },
  special_bonus_unique_faceless_void_4: { modifies: ["evade"] },
  special_bonus_unique_faceless_void_5: { modifies: ["cooldown"] },
  special_bonus_unique_faceless_void_6: { modifies: ["dot"] },
  special_bonus_unique_faceless_void_7: { modifies: ["rewind"] },
  special_bonus_unique_faceless_void_8: { modifies: ["move"] },
  special_bonus_unique_furion: { modifies: ["buffUnit"] },
  special_bonus_unique_furion_2: { modifies: ["haste"] },
  special_bonus_unique_furion_3: { modifies: ["cooldown"] },
  special_bonus_unique_furion_4: { modifies: ["hit"] },
  special_bonus_unique_furion_5: { modifies: ["hit"] },
  special_bonus_unique_furion_6: { modifies: ["cooldown"] },
  special_bonus_unique_furion_7: { modifies: ["cooldown"] },
  special_bonus_unique_furion_teleportation_barrier: { modifies: ["barrier"] },
  special_bonus_unique_grimstroke_1: { modifies: ["widen"] },
  special_bonus_unique_grimstroke_2: { modifies: ["hit"] },
  special_bonus_unique_grimstroke_3: { modifies: ["castRange"] },
  special_bonus_unique_grimstroke_4: { modifies: ["toughness"] },
  special_bonus_unique_grimstroke_6: { modifies: ["haste"] },
  special_bonus_unique_grimstroke_7: { modifies: ["cooldown"] },
  special_bonus_unique_grimstroke_8: { modifies: ["dot"] },
  special_bonus_unique_grimstroke_soul_chain_reflect_damage: {
    modifies: ["spellAmp"],
  },
  special_bonus_unique_gyrocopter_1: { modifies: ["cooldown"] },
  special_bonus_unique_gyrocopter_2: { modifies: ["quantity"] },
  special_bonus_unique_gyrocopter_3: { modifies: ["hit"] },
  special_bonus_unique_gyrocopter_5: { modifies: ["cooldown"] },
  special_bonus_unique_gyrocopter_6: { modifies: ["stun"] },
  special_bonus_unique_gyrocopter_flak_cannon_bonus_damage: {
    modifies: ["attack"],
  },
  special_bonus_unique_gyrocopter_homing_missile_damage: { modifies: ["hit"] },
  special_bonus_unique_hoodwink_acorn_shot_bounces: { modifies: ["bounce"] },
  special_bonus_unique_hoodwink_acorn_shot_charges: { modifies: ["quantity"] },
  special_bonus_unique_hoodwink_bushwhack_damage: { modifies: ["hit"] },
  special_bonus_unique_hoodwink_scurry_charges: { modifies: ["quantity"] },
  special_bonus_unique_hoodwink_sharpshooter_damage: { modifies: ["hit"] },
  special_bonus_unique_hoodwink_sharpshooter_vision: { modifies: ["vision"] },
  special_bonus_unique_huskar: { modifies: ["percentage"] },
  special_bonus_unique_huskar_2: { modifies: ["dot"] },
  special_bonus_unique_huskar_3: { modifies: ["extend"] },
  special_bonus_unique_huskar_4: { modifies: ["slow"] },
  special_bonus_unique_huskar_5: { modifies: ["extend"] },
  special_bonus_unique_huskar_6: { modifies: ["regen"] },
  special_bonus_unique_huskar_7: { modifies: ["cooldown"] },
  special_bonus_unique_invoker_13: { modifies: ["enhance"] },
  special_bonus_unique_invoker_2: { modifies: ["widen"] },
  special_bonus_unique_invoker_3: { modifies: ["cooldown"] },
  special_bonus_unique_invoker_5: { modifies: ["attack", "attackSpeed"] },
  special_bonus_unique_invoker_9: { modifies: ["cooldown"] },
  special_bonus_unique_invoker_additional_chaos_meteors: {
    modifies: ["quantity"],
  },
  special_bonus_unique_invoker_forged_spirit_armor_reduction: {
    modifies: ["armorLoss"],
  },
  special_bonus_unique_invoker_ice_wall_dps: { modifies: ["dot"] },
  special_bonus_unique_jakiro: { modifies: ["stun"] },
  special_bonus_unique_jakiro_2: { modifies: ["hit", "castRange"] },
  special_bonus_unique_jakiro_3: { modifies: ["percentage"] },
  special_bonus_unique_jakiro_4: { modifies: ["attackSlow"] },
  special_bonus_unique_jakiro_6: { modifies: ["hit"] },
  special_bonus_unique_jakiro_7: { modifies: ["dot"] },
  special_bonus_unique_jakiro_dualbreath_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_juggernaut: { modifies: ["dot"] },
  special_bonus_unique_juggernaut_3: { modifies: ["enhance"] },
  special_bonus_unique_juggernaut_4: { modifies: ["crit"] },
  special_bonus_unique_juggernaut_5: { modifies: ["cooldown"] },
  special_bonus_unique_juggernaut_blade_dance_lifesteal: {
    modifies: ["lifesteal"],
  },
  special_bonus_unique_juggernaut_blade_fury_movespeed: { modifies: ["haste"] },
  special_bonus_unique_juggernaut_omnislash_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_juggernaut_omnislash_duration: { modifies: ["extend"] },
  special_bonus_unique_keeper_of_the_light: { modifies: ["hit"] },
  special_bonus_unique_keeper_of_the_light_11: { modifies: ["haste"] },
  special_bonus_unique_keeper_of_the_light_14: { modifies: ["dispel"] },
  special_bonus_unique_keeper_of_the_light_2: { modifies: ["extend"] },
  special_bonus_unique_keeper_of_the_light_3: { modifies: ["magicLoss"] },
  special_bonus_unique_keeper_of_the_light_5: { modifies: ["hit"] },
  special_bonus_unique_keeper_of_the_light_8: { modifies: ["blind"] },
  special_bonus_unique_keeper_of_the_light_illuminate_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_kez_echo_slash_strike_count: { modifies: ["quantity"] },
  special_bonus_unique_kez_falcon_rush_attack_speed: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_kez_falcon_rush_duration: { modifies: ["extend"] },
  special_bonus_unique_kez_kazura_katana_bleed_damage: { modifies: ["dot"] },
  special_bonus_unique_kez_mark_damage: { modifies: ["crit"] },
  special_bonus_unique_kez_raptor_dance_radius: { modifies: ["widen"] },
  special_bonus_unique_kez_raptor_dance_strikes: { modifies: ["quantity"] },
  special_bonus_unique_kez_switch_weapons_swap_bonus: { modifies: ["enhance"] },
  special_bonus_unique_kunkka_2: { modifies: ["attack"] },
  special_bonus_unique_kunkka_4: { modifies: ["cleave"] },
  special_bonus_unique_kunkka_7: { modifies: ["hit", "lift"] },
  special_bonus_unique_kunkka_rum_duration: { modifies: ["extend"] },
  special_bonus_unique_kunkka_tidebringer_armor_pierce: {
    modifies: ["buffAttack"],
  },
  special_bonus_unique_kunkka_tidebringer_slow: { modifies: ["slow"] },
  special_bonus_unique_kunkka_torrent_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_largo_1: { modifies: ["hit"] },
  special_bonus_unique_largo_2: { modifies: ["regen"] },
  special_bonus_unique_largo_3: { modifies: ["percentage"] },
  special_bonus_unique_largo_4: { modifies: ["castRange", "pull"] },
  special_bonus_unique_largo_5: { modifies: ["quantity"] },
  special_bonus_unique_largo_6: { modifies: ["armor", "aura"] },
  special_bonus_unique_largo_7: { modifies: ["enhance"] },
  special_bonus_unique_largo_8: { modifies: ["quantity"] },
  special_bonus_unique_legion_commander_3: { modifies: ["enhance"] },
  special_bonus_unique_legion_commander_4: { modifies: ["hit"] },
  special_bonus_unique_legion_commander_6: { modifies: ["regen"] },
  special_bonus_unique_legion_commander_7: { modifies: ["lifesteal"] },
  special_bonus_unique_legion_commander_9: { modifies: ["cooldown"] },
  special_bonus_unique_legion_commander_duel_duration: { modifies: ["extend"] },
  special_bonus_unique_legion_commander_duel_refresh_on_victory: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_legion_commander_outfight_them_armor: {
    modifies: ["armor"],
  },
  special_bonus_unique_leshrac_1: { modifies: ["quantity"] },
  special_bonus_unique_leshrac_3: { modifies: ["hit"] },
  special_bonus_unique_leshrac_4: { modifies: ["mitigate"] },
  special_bonus_unique_leshrac_6: { modifies: ["hit"] },
  special_bonus_unique_leshrac_7: { modifies: ["quantity"] },
  special_bonus_unique_leshrac_pulse_nova_lightning: { modifies: ["modify"] },
  special_bonus_unique_lich_1: { modifies: ["regen"] },
  special_bonus_unique_lich_2: { modifies: ["extend"] },
  special_bonus_unique_lich_3: { modifies: ["cooldown"] },
  special_bonus_unique_lich_4: { modifies: ["quantity"] },
  special_bonus_unique_lich_5: { modifies: ["bounce"] },
  special_bonus_unique_lich_6: { modifies: ["widen", "hit"] },
  special_bonus_unique_lich_7: { modifies: ["modify"] },
  special_bonus_unique_lich_8: { modifies: ["mitigate"] },
  special_bonus_unique_lifestealer: { modifies: ["extend"] },
  special_bonus_unique_lifestealer_3: { modifies: ["heal", "hit"] },
  special_bonus_unique_lifestealer_4: { modifies: ["attackSpeed"] },
  special_bonus_unique_lifestealer_6: { modifies: ["lifesteal"] },
  special_bonus_unique_lifestealer_infest_damage: { modifies: ["hit"] },
  special_bonus_unique_lifestealer_infest_target_bonus: {
    modifies: ["haste", "toughness"],
  },
  special_bonus_unique_lina_1: { modifies: ["cooldown"] },
  special_bonus_unique_lina_2: { modifies: ["attackSpeed", "haste"] },
  special_bonus_unique_lina_3: { modifies: ["hit"] },
  special_bonus_unique_lina_4: { modifies: ["resistance"] },
  special_bonus_unique_lina_6: { modifies: ["cooldown"] },
  special_bonus_unique_lina_7: { modifies: ["extend"] },
  special_bonus_unique_lina_crit_debuff: { modifies: ["crit"] },
  special_bonus_unique_lion_10: { modifies: ["widen"] },
  special_bonus_unique_lion_11: { modifies: ["spellAmp", "extend"] },
  special_bonus_unique_lion_2: { modifies: ["castRange"] },
  special_bonus_unique_lion_4: { modifies: ["widen"] },
  special_bonus_unique_lion_5: { modifies: ["cooldown"] },
  special_bonus_unique_lion_6: { modifies: ["slow"] },
  special_bonus_unique_lion_8: { modifies: ["permanent", "hit"] },
  special_bonus_unique_lone_druid_1: { modifies: ["dot"] },
  special_bonus_unique_lone_druid_2: { modifies: ["extend"] },
  special_bonus_unique_lone_druid_4: { modifies: ["cooldown"] },
  special_bonus_unique_lone_druid_8: { modifies: ["resistance"] },
  special_bonus_unique_lone_druid_entangle_duration: { modifies: ["root"] },
  special_bonus_unique_lone_druid_savage_roar_aoe: { modifies: ["widen"] },
  special_bonus_unique_luna_1: { modifies: ["hit"] },
  special_bonus_unique_luna_3: { modifies: ["attack"] },
  special_bonus_unique_luna_4: { modifies: ["stun"] },
  special_bonus_unique_luna_5: { modifies: ["quantity"] },
  special_bonus_unique_luna_6: { modifies: ["cooldown"] },
  special_bonus_unique_luna_7: { modifies: ["bounce"] },
  special_bonus_unique_luna_lunar_orbit_glaive_count: {
    modifies: ["quantity"],
  },
  special_bonus_unique_luna_lunar_orbit_speed_damage: { modifies: ["enhance"] },
  special_bonus_unique_lycan_1: { modifies: ["extend"] },
  special_bonus_unique_lycan_2: { modifies: ["interval"] },
  special_bonus_unique_lycan_3: { modifies: ["attack"] },
  special_bonus_unique_lycan_4: { modifies: ["attack"] },
  special_bonus_unique_lycan_5: { modifies: ["weaken"] },
  special_bonus_unique_lycan_7: { modifies: ["toughness"] },
  special_bonus_unique_lycan_8: { modifies: ["cooldown"] },
  special_bonus_unique_lycan_howl_armor: { modifies: ["armorLoss"] },
  special_bonus_unique_magnus: { modifies: ["hit"] },
  special_bonus_unique_magnus_2: { modifies: ["modify"] },
  special_bonus_unique_magnus_5: { modifies: ["stun"] },
  special_bonus_unique_magnus_6: { modifies: ["slow"] },
  special_bonus_unique_magnus_7: { modifies: ["cooldown"] },
  special_bonus_unique_magnus_reverse_polarity_stats: { modifies: ["stats"] },
  special_bonus_unique_magnus_skewer_damage_distance: { modifies: ["hit"] },
  special_bonus_unique_marci_dispose_slow: { modifies: ["slow"] },
  special_bonus_unique_marci_grapple_damage: { modifies: ["hit"] },
  special_bonus_unique_marci_grapple_stun_duration: { modifies: ["stun"] },
  special_bonus_unique_marci_guardian_damage: { modifies: ["attack"] },
  special_bonus_unique_marci_guardian_strong_dispel: { modifies: ["dispel"] },
  special_bonus_unique_marci_rebound_radius: { modifies: ["widen"] },
  special_bonus_unique_marci_unleash_extend_duration: { modifies: ["extend"] },
  special_bonus_unique_marci_unleash_speed: { modifies: ["haste"] },
  special_bonus_unique_mars_arena_of_blood_damage: { modifies: ["hit"] },
  special_bonus_unique_mars_arena_of_blood_hp_regen: { modifies: ["regen"] },
  special_bonus_unique_mars_gods_rebuke_extra_crit: { modifies: ["crit"] },
  special_bonus_unique_mars_rebuke_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_mars_rebuke_radius: { modifies: ["widen"] },
  special_bonus_unique_mars_spear_bonus_damage: { modifies: ["hit"] },
  special_bonus_unique_mars_spear_stun_duration: { modifies: ["stun"] },
  special_bonus_unique_medusa: { modifies: ["extend"] },
  special_bonus_unique_medusa_2: { modifies: ["buffAttack"] },
  special_bonus_unique_medusa_5: { modifies: ["cooldown"] },
  special_bonus_unique_medusa_8: { modifies: ["amplify"] },
  special_bonus_unique_medusa_gorgons_grasp_radius: { modifies: ["widen"] },
  special_bonus_unique_medusa_gorgons_grasp_volleys: { modifies: ["quantity"] },
  special_bonus_unique_medusa_snake_damage: { modifies: ["hit", "mana"] },
  special_bonus_unique_meepo_2: { modifies: ["hit"] },
  special_bonus_unique_meepo_3: { modifies: ["cooldown"] },
  special_bonus_unique_meepo_4: { modifies: ["accuracy"] },
  special_bonus_unique_meepo_6: { modifies: ["onHit"] },
  special_bonus_unique_meepo_poof_cast_point: { modifies: ["casting"] },
  special_bonus_unique_mirana_1: { modifies: ["attackSpeed"] },
  special_bonus_unique_mirana_2: { modifies: ["quantity"] },
  special_bonus_unique_mirana_3: { modifies: ["cooldown"] },
  special_bonus_unique_mirana_4: { modifies: ["cooldown"] },
  special_bonus_unique_mirana_5: { modifies: ["evade"] },
  special_bonus_unique_mirana_6: { modifies: ["move"] },
  special_bonus_unique_mirana_7: { modifies: ["hit"] },
  special_bonus_unique_mirana_quiver_damage: { modifies: ["onHit"] },
  special_bonus_unique_monkey_king_10: { modifies: ["crit"] },
  special_bonus_unique_monkey_king_11: { modifies: ["enhance"] },
  special_bonus_unique_monkey_king_2: { modifies: ["attack"] },
  special_bonus_unique_monkey_king_3: { modifies: ["undispellable"] },
  special_bonus_unique_monkey_king_6: { modifies: ["summon"] },
  special_bonus_unique_monkey_king_7: { modifies: ["castRange"] },
  special_bonus_unique_monkey_king_8: { modifies: ["cooldown"] },
  special_bonus_unique_monkey_king_9: { modifies: ["stun"] },
  special_bonus_unique_morphling_1: { modifies: ["move"] },
  special_bonus_unique_morphling_7: { modifies: ["cooldown"] },
  special_bonus_unique_morphling_8: { modifies: ["extend"] },
  special_bonus_unique_morphling_waveform_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_muerta_calling_hp_regen: { modifies: ["regen"] },
  special_bonus_unique_muerta_dead_shot_charges: { modifies: ["quantity"] },
  special_bonus_unique_muerta_dead_shot_range: { modifies: ["castRange"] },
  special_bonus_unique_muerta_gunslinger_double_shot_chance: {
    modifies: ["strike"],
  },
  special_bonus_unique_muerta_pierce_the_veil_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_muerta_the_calling_num_revenants: {
    modifies: ["quantity"],
  },
  special_bonus_unique_naga_siren: { modifies: ["illusion"] },
  special_bonus_unique_naga_siren_2: { modifies: ["hit"] },
  special_bonus_unique_naga_siren_3: { modifies: ["mitigate"] },
  special_bonus_unique_naga_siren_4: { modifies: ["attack"] },
  special_bonus_unique_naga_siren_5: { modifies: ["cooldown"] },
  special_bonus_unique_naga_siren_6: { modifies: ["cooldown"] },
  special_bonus_unique_naga_siren_reel_in_speed: { modifies: ["pull"] },
  special_bonus_unique_necrophos: { modifies: ["cooldown"] },
  special_bonus_unique_necrophos_3: { modifies: ["slow"] },
  special_bonus_unique_necrophos_4: { modifies: ["heal"] },
  special_bonus_unique_necrophos_5: { modifies: ["antiHeal"] },
  special_bonus_unique_necrophos_6: { modifies: ["cooldown"] },
  special_bonus_unique_necrophos_heartstopper_regen_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_necrophos_reaper_scythe_damage_per_health: {
    modifies: ["hit"],
  },
  special_bonus_unique_nevermore_1: { modifies: ["persistent"] },
  special_bonus_unique_nevermore_3: { modifies: ["armorLoss"] },
  special_bonus_unique_nevermore_4: { modifies: ["attackSpeed"] },
  special_bonus_unique_nevermore_6: { modifies: ["fear"] },
  special_bonus_unique_nevermore_7: { modifies: ["hit"] },
  special_bonus_unique_nevermore_frenzy_castspeed: { modifies: ["casting"] },
  special_bonus_unique_nevermore_frenzy_max_collection_count: {
    modifies: ["resource"],
  },
  special_bonus_unique_nevermore_raze_procsattacks: { modifies: ["strike"] },
  special_bonus_unique_night_stalker: { modifies: ["cooldown"] },
  special_bonus_unique_night_stalker_2: { modifies: ["lifesteal"] },
  special_bonus_unique_night_stalker_3: { modifies: ["attack"] },
  special_bonus_unique_night_stalker_4: { modifies: ["cooldown"] },
  special_bonus_unique_night_stalker_crippling_fear_damage: {
    modifies: ["dot"],
  },
  special_bonus_unique_night_stalker_crippling_fear_radius: {
    modifies: ["widen"],
  },
  special_bonus_unique_night_stalker_hunter_status_resist: {
    modifies: ["resistance"],
  },
  special_bonus_unique_nyx: { modifies: ["widen"] },
  special_bonus_unique_nyx_2: { modifies: ["hit"] },
  special_bonus_unique_nyx_3: { modifies: ["stun"] },
  special_bonus_unique_nyx_4: { modifies: ["retaliate"] },
  special_bonus_unique_nyx_6: { modifies: ["stun"] },
  special_bonus_unique_nyx_jolt_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_nyx_vendetta_damage: { modifies: ["onHit"] },
  special_bonus_unique_ogre_magi: { modifies: ["attackSpeed"] },
  special_bonus_unique_ogre_magi_2: { modifies: ["hit"] },
  special_bonus_unique_ogre_magi_3: { modifies: ["modify"] },
  special_bonus_unique_ogre_magi_4: { modifies: ["dot"] },
  special_bonus_unique_ogre_magi_dumb_luck_mana: {
    modifies: ["manaPool", "mana"],
  },
  special_bonus_unique_ogre_magi_multicast_chance: { modifies: ["recast"] },
  special_bonus_unique_omniknight_1: { modifies: ["hit", "heal"] },
  special_bonus_unique_omniknight_2: { modifies: ["castRange"] },
  special_bonus_unique_omniknight_3: { modifies: ["cooldown"] },
  special_bonus_unique_omniknight_4: { modifies: ["onHit"] },
  special_bonus_unique_omniknight_6: { modifies: ["cooldown"] },
  special_bonus_unique_omniknight_7: { modifies: ["cooldown"] },
  special_bonus_unique_omniknight_degen_aura_radius: { modifies: ["widen"] },
  special_bonus_unique_oracle: { modifies: ["extend"] },
  special_bonus_unique_oracle_2: { modifies: ["extend"] },
  special_bonus_unique_oracle_3: { modifies: ["widen"] },
  special_bonus_unique_oracle_5: { modifies: ["cooldown"] },
  special_bonus_unique_oracle_6: { modifies: ["cooldown"] },
  special_bonus_unique_oracle_7: { modifies: ["purge", "dispel"] },
  special_bonus_unique_oracle_8: { modifies: ["hit"] },
  special_bonus_unique_oracle_9: { modifies: ["armor"] },
  special_bonus_unique_outworld_devourer: { modifies: ["onHit"] },
  special_bonus_unique_outworld_devourer_3: { modifies: ["haste"] },
  special_bonus_unique_outworld_devourer_4: { modifies: ["steal"] },
  special_bonus_unique_outworld_devourer_5: { modifies: ["cooldown"] },
  special_bonus_unique_outworld_devourer_astral_castrange: {
    modifies: ["castRange"],
  },
  special_bonus_unique_outworld_devourer_barrier: { modifies: ["cooldown"] },
  special_bonus_unique_outworld_devourer_flux_restore: { modifies: ["mana"] },
  special_bonus_unique_pangolier: { modifies: ["castRange"] },
  special_bonus_unique_pangolier_3: { modifies: ["hit"] },
  special_bonus_unique_pangolier_4: { modifies: ["cooldown"] },
  special_bonus_unique_pangolier_5: { modifies: ["cooldown"] },
  special_bonus_unique_pangolier_6: { modifies: ["extend"] },
  special_bonus_unique_pangolier_luckyshot_armor: { modifies: ["armorLoss"] },
  special_bonus_unique_pangolier_shield_crash_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_pangolier_shield_crash_herostacks: {
    modifies: ["barrier"],
  },
  special_bonus_unique_phantom_assassin: { modifies: ["quantity"] },
  special_bonus_unique_phantom_assassin_2: { modifies: ["crit"] },
  special_bonus_unique_phantom_assassin_3: { modifies: ["evade"] },
  special_bonus_unique_phantom_assassin_4: { modifies: ["extend"] },
  special_bonus_unique_phantom_assassin_5: { modifies: ["hit"] },
  special_bonus_unique_phantom_assassin_6: { modifies: ["castRange"] },
  special_bonus_unique_phantom_assassin_7: { modifies: ["cooldown"] },
  special_bonus_unique_phantom_assassin_strike_aspd: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_phantom_lancer_4: { modifies: ["cooldown"] },
  special_bonus_unique_phantom_lancer_doppelwalk_cast_range: {
    modifies: ["castRange"],
  },
  special_bonus_unique_phantom_lancer_illusion_lances: { modifies: ["hit"] },
  special_bonus_unique_phantom_lancer_illusory_armaments_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_phantom_lancer_juxtapose_damage_in: {
    modifies: ["mitigate"],
  },
  special_bonus_unique_phantom_lancer_juxtapose_illusio_proc_chance: {
    modifies: ["illusion"],
  },
  special_bonus_unique_phantom_lancer_lance_damage: { modifies: ["hit"] },
  special_bonus_unique_phantom_lancer_lance_slow_duration: {
    modifies: ["slow"],
  },
  special_bonus_unique_phoenix_1: { modifies: ["toughness"] },
  special_bonus_unique_phoenix_2: { modifies: ["stun"] },
  special_bonus_unique_phoenix_3: { modifies: ["dot"] },
  special_bonus_unique_phoenix_4: { modifies: ["castRange"] },
  special_bonus_unique_phoenix_5: { modifies: ["percentage"] },
  special_bonus_unique_phoenix_6: { modifies: ["slow"] },
  special_bonus_unique_phoenix_dying_light_damage: { modifies: ["percentage"] },
  special_bonus_unique_primal_beast_colossal_trample: { modifies: ["enhance"] },
  special_bonus_unique_primal_beast_pulverize_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_primal_beast_roar_dispells: { modifies: ["dispel"] },
  special_bonus_unique_primal_beast_trample_attack_damage: {
    modifies: ["hit"],
  },
  special_bonus_unique_primal_beast_trample_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_primal_beast_trample_magic_resist: {
    modifies: ["resistance"],
  },
  special_bonus_unique_primal_beast_uproar_armor: { modifies: ["armor"] },
  special_bonus_unique_puck: { modifies: ["cooldown"] },
  special_bonus_unique_puck_2: { modifies: ["cooldown"] },
  special_bonus_unique_puck_5: { modifies: ["regen", "mana"] },
  special_bonus_unique_puck_6: { modifies: ["hit"] },
  special_bonus_unique_puck_7: { modifies: ["silence"] },
  special_bonus_unique_puck_coil_damage: { modifies: ["hit"] },
  special_bonus_unique_puck_orb_damage: { modifies: ["hit"] },
  special_bonus_unique_puck_rift_radius: { modifies: ["widen", "castRange"] },
  special_bonus_unique_pudge_1: { modifies: ["toughness", "damageBlock"] },
  special_bonus_unique_pudge_3: { modifies: ["hit", "heal"] },
  special_bonus_unique_pudge_4: { modifies: ["slow"] },
  special_bonus_unique_pudge_5: { modifies: ["cooldown"] },
  special_bonus_unique_pudge_6: { modifies: ["extend"] },
  special_bonus_unique_pudge_7: { modifies: ["hit"] },
  special_bonus_unique_pugna_1: { modifies: ["healingAmp"] },
  special_bonus_unique_pugna_2: { modifies: ["hit"] },
  special_bonus_unique_pugna_3: { modifies: ["punish"] },
  special_bonus_unique_pugna_4: { modifies: ["cooldown"] },
  special_bonus_unique_pugna_5: { modifies: ["extend"] },
  special_bonus_unique_pugna_6: { modifies: ["toughness"] },
  special_bonus_unique_pugna_decrepify_ally_movespeed: { modifies: ["haste"] },
  special_bonus_unique_queen_of_pain_1: { modifies: ["attackSpeed"] },
  special_bonus_unique_queen_of_pain_2: { modifies: ["hit"] },
  special_bonus_unique_queen_of_pain_3: { modifies: ["cooldown"] },
  special_bonus_unique_queen_of_pain_4: { modifies: ["dot"] },
  special_bonus_unique_queen_of_pain_6: { modifies: ["cooldown"] },
  special_bonus_unique_queen_of_pain_7: { modifies: ["hit"] },
  special_bonus_unique_razor: { modifies: ["steal"] },
  special_bonus_unique_razor_2: { modifies: ["multiHit"] },
  special_bonus_unique_razor_4: { modifies: ["slow"] },
  special_bonus_unique_razor_plasmafield_second_ring: { modifies: ["recast"] },
  special_bonus_unique_razor_static_link_aspd: { modifies: ["steal"] },
  special_bonus_unique_razor_storm_surge_damage_and_slow: {
    modifies: ["slow", "hit"],
  },
  special_bonus_unique_riki_1: { modifies: ["onHit"] },
  special_bonus_unique_riki_3: { modifies: ["cooldown"] },
  special_bonus_unique_riki_5: { modifies: ["cooldown"] },
  special_bonus_unique_riki_6: { modifies: ["cooldown"] },
  special_bonus_unique_riki_7: { modifies: ["widen"] },
  special_bonus_unique_riki_8: { modifies: ["haste"] },
  special_bonus_unique_riki_9: { modifies: ["castRange"] },
  special_bonus_unique_riki_tricks_dmg: { modifies: ["buffAttack"] },
  special_bonus_unique_ringmaster_dagger_bleed_and_slow_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_ringmaster_dagger_charge: { modifies: ["quantity"] },
  special_bonus_unique_ringmaster_dagger_penetrates: { modifies: ["modify"] },
  special_bonus_unique_ringmaster_the_box_strong_dispel_and_flying: {
    modifies: ["dispel", "terrain"],
  },
  special_bonus_unique_ringmaster_wheel_radius: {
    modifies: ["widen", "castRange"],
  },
  special_bonus_unique_ringmaster_whip_damage: { modifies: ["hit"] },
  special_bonus_unique_ringmaster_whip_debuff_immunity: {
    modifies: ["debuffImmunity"],
  },
  special_bonus_unique_ringmaster_whip_radius: { modifies: ["widen"] },
  special_bonus_unique_rubick_3: { modifies: ["cooldown"] },
  special_bonus_unique_rubick_4: { modifies: ["cooldown"] },
  special_bonus_unique_rubick_5: { modifies: ["spellAmp"] },
  special_bonus_unique_rubick_6: { modifies: ["discount"] },
  special_bonus_unique_rubick_8: { modifies: ["hit"] },
  special_bonus_unique_rubick_curiosity_factor: { modifies: ["enhance"] },
  special_bonus_unique_rubick_fade_bolt_spell_reduction: {
    modifies: ["weaken"],
  },
  special_bonus_unique_sand_king: { modifies: ["quantity"] },
  special_bonus_unique_sand_king_2: { modifies: ["dot"] },
  special_bonus_unique_sand_king_3: { modifies: ["slow"] },
  special_bonus_unique_sand_king_4: { modifies: ["slow", "blind"] },
  special_bonus_unique_sand_king_7: { modifies: ["cooldown"] },
  special_bonus_unique_sand_king_8: { modifies: ["castRange"] },
  special_bonus_unique_sand_king_caustic_finale_radius: { modifies: ["widen"] },
  special_bonus_unique_sand_king_scorpion_strike_damage: { modifies: ["hit"] },
  special_bonus_unique_shadow_demon_3: { modifies: ["cooldown"] },
  special_bonus_unique_shadow_demon_4: { modifies: ["hit"] },
  special_bonus_unique_shadow_demon_7: { modifies: ["quantity"] },
  special_bonus_unique_shadow_demon_9: { modifies: ["cooldown"] },
  special_bonus_unique_shadow_demon_disseminate_damage: {
    modifies: ["transfer"],
  },
  special_bonus_unique_shadow_demon_purge_poison: { modifies: ["modify"] },
  special_bonus_unique_shadow_shaman_1: { modifies: ["toughness"] },
  special_bonus_unique_shadow_shaman_2: { modifies: ["extend"] },
  special_bonus_unique_shadow_shaman_3: { modifies: ["hit"] },
  special_bonus_unique_shadow_shaman_4: { modifies: ["quantity"] },
  special_bonus_unique_shadow_shaman_6: { modifies: ["hit"] },
  special_bonus_unique_shadow_shaman_7: { modifies: ["breakPassive"] },
  special_bonus_unique_shadow_shaman_8: { modifies: ["range"] },
  special_bonus_unique_silencer_3: { modifies: ["onHit"] },
  special_bonus_unique_silencer_4: { modifies: ["widen"] },
  special_bonus_unique_silencer_5: { modifies: ["steal"] },
  special_bonus_unique_silencer_7: { modifies: ["cooldown"] },
  special_bonus_unique_silencer_arcane_curse_duration: { modifies: ["extend"] },
  special_bonus_unique_silencer_brain_drain_damage: { modifies: ["spellAmp"] },
  special_bonus_unique_silencer_global_duration: { modifies: ["extend"] },
  special_bonus_unique_skywrath: { modifies: ["cooldown"] },
  special_bonus_unique_skywrath_2: { modifies: ["hit"] },
  special_bonus_unique_skywrath_3: { modifies: ["amplify"] },
  special_bonus_unique_skywrath_4: { modifies: ["modify", "global"] },
  special_bonus_unique_skywrath_5: { modifies: ["hit"] },
  special_bonus_unique_skywrath_6: { modifies: ["castRange"] },
  special_bonus_unique_skywrath_concussive_shot_slow: { modifies: ["slow"] },
  special_bonus_unique_slardar: { modifies: ["hit"] },
  special_bonus_unique_slardar_2: { modifies: ["onHit"] },
  special_bonus_unique_slardar_3: { modifies: ["undispellable"] },
  special_bonus_unique_slardar_4: { modifies: ["cooldown"] },
  special_bonus_unique_slardar_5: { modifies: ["armorLoss"] },
  special_bonus_unique_slardar_6: { modifies: ["attack"] },
  special_bonus_unique_slardar_7: { modifies: ["extend"] },
  special_bonus_unique_slark: { modifies: ["leash"] },
  special_bonus_unique_slark_2: { modifies: ["hit"] },
  special_bonus_unique_slark_3: { modifies: ["extend"] },
  special_bonus_unique_slark_4: { modifies: ["extend"] },
  special_bonus_unique_slark_5: { modifies: ["steal"] },
  special_bonus_unique_slark_6: { modifies: ["cooldown"] },
  special_bonus_unique_slark_7: { modifies: ["attackSpeed"] },
  special_bonus_unique_slark_8: { modifies: ["regen"] },
  special_bonus_unique_snapfire_1: { modifies: ["quantity"] },
  special_bonus_unique_snapfire_2: { modifies: ["quantity"] },
  special_bonus_unique_snapfire_5: { modifies: ["dot"] },
  special_bonus_unique_snapfire_6: { modifies: ["buffAttack"] },
  special_bonus_unique_snapfire_7: { modifies: ["hit"] },
  special_bonus_unique_snapfire_8: { modifies: ["quantity"] },
  special_bonus_unique_snapfire_firesnap_cookie_additional_charge: {
    modifies: ["quantity"],
  },
  special_bonus_unique_sniper_1: { modifies: ["hit"] },
  special_bonus_unique_sniper_2: { modifies: ["cooldown"] },
  special_bonus_unique_sniper_3: { modifies: ["push"] },
  special_bonus_unique_sniper_4: { modifies: ["extend"] },
  special_bonus_unique_sniper_5: { modifies: ["range"] },
  special_bonus_unique_sniper_6: { modifies: ["attackSpeed"] },
  special_bonus_unique_sniper_headshot_damage: { modifies: ["onHit"] },
  special_bonus_unique_sniper_shrapnel_damage: { modifies: ["hit"] },
  special_bonus_unique_spectre: { modifies: ["cooldown"] },
  special_bonus_unique_spectre_2: { modifies: ["hit"] },
  special_bonus_unique_spectre_3: { modifies: ["slow", "haste"] },
  special_bonus_unique_spectre_4: { modifies: ["attack"] },
  special_bonus_unique_spectre_5: { modifies: ["mitigate"] },
  special_bonus_unique_spectre_6: { modifies: ["hit"] },
  special_bonus_unique_spectre_shadow_step_duration: { modifies: ["extend"] },
  special_bonus_unique_spirit_breaker_2: { modifies: ["cooldown"] },
  special_bonus_unique_spirit_breaker_3: { modifies: ["hit"] },
  special_bonus_unique_spirit_breaker_4: { modifies: ["cooldown"] },
  special_bonus_unique_spirit_breaker_increased_charge_speed: {
    modifies: ["haste"],
  },
  special_bonus_unique_spirit_breaker_shield: { modifies: ["barrier"] },
  special_bonus_unique_storm_spirit: { modifies: ["extend"] },
  special_bonus_unique_storm_spirit_4: { modifies: ["modify"] },
  special_bonus_unique_storm_spirit_5: { modifies: ["hit"] },
  special_bonus_unique_storm_spirit_7: { modifies: ["bounce"] },
  special_bonus_unique_storm_spirit_8: { modifies: ["cooldown"] },
  special_bonus_unique_storm_spirit_overload_aspd: {
    modifies: ["attackSlow", "slow"],
  },
  special_bonus_unique_sven_2: { modifies: ["attack"] },
  special_bonus_unique_sven_3: { modifies: ["cooldown"] },
  special_bonus_unique_sven_4: { modifies: ["stun"] },
  special_bonus_unique_sven_5: { modifies: ["extend"] },
  special_bonus_unique_sven_7: { modifies: ["armor"] },
  special_bonus_unique_sven_8: { modifies: ["cleave"] },
  special_bonus_unique_sven_gods_strength_slow_resist: {
    modifies: ["resistance"],
  },
  special_bonus_unique_sven_stormhammer_cooldown: {
    modifies: ["cooldown", "discount"],
  },
  special_bonus_unique_techies: { modifies: ["hit"] },
  special_bonus_unique_techies_2: { modifies: ["hit"] },
  special_bonus_unique_techies_3: { modifies: ["cooldown"] },
  special_bonus_unique_techies_4: { modifies: ["delay"] },
  special_bonus_unique_techies_5: { modifies: ["cooldown"] },
  special_bonus_unique_techies_tazer_duration: {
    modifies: ["extend", "disarm"],
  },
  special_bonus_unique_templar_assassin: { modifies: ["quantity"] },
  special_bonus_unique_templar_assassin_3: { modifies: ["slow"] },
  special_bonus_unique_templar_assassin_4: { modifies: ["dispel"] },
  special_bonus_unique_templar_assassin_6: { modifies: ["quantity"] },
  special_bonus_unique_templar_assassin_7: { modifies: ["stun"] },
  special_bonus_unique_templar_assassin_8: { modifies: ["armorLoss"] },
  special_bonus_unique_templar_assassin_meld_attack_range_bonus: {
    modifies: ["range"],
  },
  special_bonus_unique_templar_assassin_meld_duration: { modifies: ["extend"] },
  special_bonus_unique_terrorblade: { modifies: ["cooldown"] },
  special_bonus_unique_terrorblade_2: { modifies: ["extend"] },
  special_bonus_unique_terrorblade_3: { modifies: ["extend"] },
  special_bonus_unique_terrorblade_4: { modifies: ["cooldown"] },
  special_bonus_unique_terrorblade_5: { modifies: ["extend"] },
  special_bonus_unique_terrorblade_metamorphosis_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_terrorblade_sunder_hp_threshold: {
    modifies: ["modify"],
  },
  special_bonus_unique_tidehunter: { modifies: ["armorLoss"] },
  special_bonus_unique_tidehunter_10: { modifies: ["building", "modify"] },
  special_bonus_unique_tidehunter_2: { modifies: ["hit"] },
  special_bonus_unique_tidehunter_3: { modifies: ["weaken"] },
  special_bonus_unique_tidehunter_5: { modifies: ["slow"] },
  special_bonus_unique_tidehunter_7: { modifies: ["stun"] },
  special_bonus_unique_tidehunter_ravage_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_tidehunter_smash_on_blubber: { modifies: ["modify"] },
  special_bonus_unique_timbersaw: { modifies: ["hit"] },
  special_bonus_unique_timbersaw_2: { modifies: ["stack"] },
  special_bonus_unique_timbersaw_3: { modifies: ["move"] },
  special_bonus_unique_timbersaw_4: { modifies: ["slow"] },
  special_bonus_unique_timbersaw_5: { modifies: ["attributeLoss"] },
  special_bonus_unique_timbersaw_exposure_therapy_health: {
    modifies: ["heal"],
  },
  special_bonus_unique_timbersaw_reactive_armor_regen_per_stack: {
    modifies: ["regen"],
  },
  special_bonus_unique_tinker: { modifies: ["hit"] },
  special_bonus_unique_tinker_4: { modifies: ["widen"] },
  special_bonus_unique_tinker_5: { modifies: ["casting"] },
  special_bonus_unique_tinker_deploy_turrets_knockback: { modifies: ["push"] },
  special_bonus_unique_tinker_deploy_turrets_missile_damage: {
    modifies: ["hit"],
  },
  special_bonus_unique_tinker_march_duration: { modifies: ["extend"] },
  special_bonus_unique_tinker_rearm_channel_time: { modifies: ["casting"] },
  special_bonus_unique_tiny: { modifies: ["hit"] },
  special_bonus_unique_tiny_2: { modifies: ["quantity"] },
  special_bonus_unique_tiny_3: { modifies: ["cooldown"] },
  special_bonus_unique_tiny_4: { modifies: ["castRange"] },
  special_bonus_unique_tiny_5: { modifies: ["modify"] },
  special_bonus_unique_tiny_6: { modifies: ["quantity"] },
  special_bonus_unique_tiny_7: { modifies: ["attack"] },
  special_bonus_unique_treant_13: { modifies: ["damageBlock"] },
  special_bonus_unique_treant_14: { modifies: ["cooldown"] },
  special_bonus_unique_treant_2: { modifies: ["onHit"] },
  special_bonus_unique_treant_3: { modifies: ["heal"] },
  special_bonus_unique_treant_7: { modifies: ["widen"] },
  special_bonus_unique_treant_8: { modifies: ["heal"] },
  special_bonus_unique_treant_9: { modifies: ["hit"] },
  special_bonus_unique_troll_warlord: { modifies: ["extend"] },
  special_bonus_unique_troll_warlord_2: { modifies: ["haste"] },
  special_bonus_unique_troll_warlord_3: { modifies: ["hit"] },
  special_bonus_unique_troll_warlord_4: { modifies: ["dispel"] },
  special_bonus_unique_troll_warlord_5: { modifies: ["attackSpeed"] },
  special_bonus_unique_troll_warlord_6: { modifies: ["modify"] },
  special_bonus_unique_troll_warlord_battle_trance_movespeed: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_troll_warlord_whirling_axes_debuff_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_tusk: { modifies: ["crit"] },
  special_bonus_unique_tusk_2: { modifies: ["hit"] },
  special_bonus_unique_tusk_3: { modifies: ["extend"] },
  special_bonus_unique_tusk_4: { modifies: ["modify"] },
  special_bonus_unique_tusk_6: { modifies: ["cooldown"] },
  special_bonus_unique_tusk_7: { modifies: ["stun"] },
  special_bonus_unique_tusk_shard_dps: { modifies: ["slow", "dot"] },
  special_bonus_unique_underlord: { modifies: ["root"] },
  special_bonus_unique_underlord_3: { modifies: ["weaken", "attack"] },
  special_bonus_unique_underlord_4: { modifies: ["dot"] },
  special_bonus_unique_underlord_5: { modifies: ["cooldown"] },
  special_bonus_unique_underlord_6: { modifies: ["slow"] },
  special_bonus_unique_underlord_7: { modifies: ["haste", "mitigate"] },
  special_bonus_unique_underlord_8: { modifies: ["extend"] },
  special_bonus_unique_underlord_9: { modifies: ["dot"] },
  special_bonus_unique_undying: { modifies: ["attack"] },
  special_bonus_unique_undying_2: { modifies: ["cooldown"] },
  special_bonus_unique_undying_3: { modifies: ["summon"] },
  special_bonus_unique_undying_4: { modifies: ["stats"] },
  special_bonus_unique_undying_5: { modifies: ["toughness"] },
  special_bonus_unique_undying_6: { modifies: ["hit", "heal"] },
  special_bonus_unique_undying_7: { modifies: ["cooldown"] },
  special_bonus_unique_undying_8: { modifies: ["hit"] },
  special_bonus_unique_ursa: { modifies: ["onHit"] },
  special_bonus_unique_ursa_2: { modifies: ["widen"] },
  special_bonus_unique_ursa_3: { modifies: ["quantity"] },
  special_bonus_unique_ursa_4: { modifies: ["extend"] },
  special_bonus_unique_ursa_7: { modifies: ["quantity"] },
  special_bonus_unique_ursa_8: { modifies: ["resistance"] },
  special_bonus_unique_ursa_maul_health: { modifies: ["attack"] },
  special_bonus_unique_vengeful_spirit_1: { modifies: ["stun"] },
  special_bonus_unique_vengeful_spirit_2: { modifies: ["attack"] },
  special_bonus_unique_vengeful_spirit_4: { modifies: ["armorLoss"] },
  special_bonus_unique_vengeful_spirit_5: { modifies: ["cooldown"] },
  special_bonus_unique_vengeful_spirit_9: { modifies: ["cooldown"] },
  special_bonus_unique_vengeful_spirit_missile_castrange: {
    modifies: ["castRange"],
  },
  special_bonus_unique_vengeful_spirit_swap_damage: { modifies: ["hit"] },
  special_bonus_unique_vengeful_spirit_wave_of_terror_steal: {
    modifies: ["steal"],
  },
  special_bonus_unique_venomancer: { modifies: ["buffUnit"] },
  special_bonus_unique_venomancer_2: { modifies: ["slow"] },
  special_bonus_unique_venomancer_3: { modifies: ["cooldown"] },
  special_bonus_unique_venomancer_4: { modifies: ["hit"] },
  special_bonus_unique_venomancer_5: { modifies: ["undispellable"] },
  special_bonus_unique_venomancer_8: { modifies: ["cooldown"] },
  special_bonus_unique_venomancer_plague_spread: { modifies: ["widen"] },
  special_bonus_unique_venomancer_poisonsting_regen_reduction: {
    modifies: ["antiHeal"],
  },
  special_bonus_unique_viper_1: { modifies: ["dot"] },
  special_bonus_unique_viper_2: { modifies: ["dot"] },
  special_bonus_unique_viper_3: { modifies: ["dot"] },
  special_bonus_unique_viper_4: { modifies: ["extend"] },
  special_bonus_unique_viper_7: { modifies: ["slow", "dot"] },
  special_bonus_unique_viper_8: { modifies: ["discount", "cooldown"] },
  special_bonus_unique_viper_nethertoxin_radius: { modifies: ["widen"] },
  special_bonus_unique_viper_predator_damage: { modifies: ["onHit"] },
  special_bonus_unique_visage_1: { modifies: ["armorLoss"] },
  special_bonus_unique_visage_3: { modifies: ["quantity"] },
  special_bonus_unique_visage_4: { modifies: ["hit"] },
  special_bonus_unique_visage_6: { modifies: ["summon"] },
  special_bonus_unique_visage_7: { modifies: ["attack"] },
  special_bonus_unique_visage_cloak_recovery_time: { modifies: ["cooldown"] },
  special_bonus_unique_visage_grave_chill_duration: { modifies: ["extend"] },
  special_bonus_unique_visage_soul_assumption_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_void_spirit_1: { modifies: ["cooldown"] },
  special_bonus_unique_void_spirit_2: { modifies: ["hit"] },
  special_bonus_unique_void_spirit_3: { modifies: ["root"] },
  special_bonus_unique_void_spirit_4: { modifies: ["hit"] },
  special_bonus_unique_void_spirit_8: { modifies: ["crit"] },
  special_bonus_unique_void_spirit_dissimilate_outerring: {
    modifies: ["widen"],
  },
  special_bonus_unique_void_spirit_resonant_pulse_barrier: {
    modifies: ["barrier"],
  },
  special_bonus_unique_warlock_1: { modifies: ["mitigate"] },
  special_bonus_unique_warlock_10: { modifies: ["attackSpeed"] },
  special_bonus_unique_warlock_3: { modifies: ["hit"] },
  special_bonus_unique_warlock_4: { modifies: ["summon"] },
  special_bonus_unique_warlock_5: { modifies: ["transfer"] },
  special_bonus_unique_warlock_7: { modifies: ["widen"] },
  special_bonus_unique_warlock_fatal_bonds_count: { modifies: ["quantity"] },
  special_bonus_unique_warlock_upheaval_aoe: { modifies: ["widen"] },
  special_bonus_unique_weaver_1: { modifies: ["hit"] },
  special_bonus_unique_weaver_2: { modifies: ["onHit"] },
  special_bonus_unique_weaver_3: { modifies: ["armorLoss"] },
  special_bonus_unique_weaver_4: { modifies: ["toughness"] },
  special_bonus_unique_weaver_5: { modifies: ["quantity"] },
  special_bonus_unique_weaver_6: { modifies: ["cooldown"] },
  special_bonus_unique_weaver_shukuchi_movespeed: { modifies: ["haste"] },
  special_bonus_unique_windranger_2: { modifies: ["cooldown"] },
  special_bonus_unique_windranger_3: { modifies: ["enhance"] },
  special_bonus_unique_windranger_4: { modifies: ["extend"] },
  special_bonus_unique_windranger_5: { modifies: ["haste"] },
  special_bonus_unique_windranger_6: { modifies: ["stun"] },
  special_bonus_unique_windranger_7: { modifies: ["execute"] },
  special_bonus_unique_windranger_8: { modifies: ["attack"] },
  special_bonus_unique_windranger_powershot_slow: { modifies: ["slow"] },
  special_bonus_unique_winter_wyvern_1: { modifies: ["slow"] },
  special_bonus_unique_winter_wyvern_2: { modifies: ["widen"] },
  special_bonus_unique_winter_wyvern_3: { modifies: ["attackSpeed"] },
  special_bonus_unique_winter_wyvern_4: { modifies: ["stun"] },
  special_bonus_unique_winter_wyvern_5: { modifies: ["heal"] },
  special_bonus_unique_winter_wyvern_6: { modifies: ["extend"] },
  special_bonus_unique_winter_wyvern_7: { modifies: ["hit"] },
  special_bonus_unique_wisp: { modifies: ["hit"] },
  special_bonus_unique_wisp_10: { modifies: ["regen"] },
  special_bonus_unique_wisp_3: { modifies: ["haste"] },
  special_bonus_unique_wisp_4: { modifies: ["strike"] },
  special_bonus_unique_wisp_6: { modifies: ["cooldown"] },
  special_bonus_unique_wisp_overcharge_duration: { modifies: ["extend"] },
  special_bonus_unique_wisp_relocate_delay: { modifies: ["casting"] },
  special_bonus_unique_witch_doctor_2: { modifies: ["heal"] },
  special_bonus_unique_witch_doctor_3: { modifies: ["bounce"] },
  special_bonus_unique_witch_doctor_4: { modifies: ["discount"] },
  special_bonus_unique_witch_doctor_5: { modifies: ["attack"] },
  special_bonus_unique_witch_doctor_6: { modifies: ["cooldown"] },
  special_bonus_unique_witch_doctor_7: { modifies: ["extend"] },
  special_bonus_unique_witch_doctor_maledict_spread: {
    modifies: ["hit", "area"],
  },
  special_bonus_unique_wraith_king_10: { modifies: ["cooldown"] },
  special_bonus_unique_wraith_king_11: { modifies: ["stun"] },
  special_bonus_unique_wraith_king_2: { modifies: ["lifesteal"] },
  special_bonus_unique_wraith_king_4: { modifies: ["modify", "linked"] },
  special_bonus_unique_wraith_king_facet_1: { modifies: ["slow"] },
  special_bonus_unique_wraith_king_facet_3: { modifies: ["quantity"] },
  special_bonus_unique_zeus: { modifies: ["quantity"] },
  special_bonus_unique_zeus_2: { modifies: ["hit"] },
  special_bonus_unique_zeus_3: { modifies: ["stun"] },
  special_bonus_unique_zeus_4: { modifies: ["hit"] },
  special_bonus_unique_zeus_5: { modifies: ["widen"] },
  special_bonus_unique_zeus_6: { modifies: ["discount", "cooldown"] },
  special_bonus_unique_zeus_jump_charges: { modifies: ["quantity"] },
  spectre_desolate: { tags: ["onHit", "trigger"] },
  spectre_dispersion: {
    tags: ["mitigate", "retaliate", "area"],
    branches: [{ tags: ["modify", "retaliate"], requires: ["shard"] }],
  },
  spectre_haunt: {
    tags: ["illusion", "global", "uncontrolled"],
    branches: [
      { tags: ["fear", "slow", "area", "cooldown"], requires: ["scepter"] },
    ],
  },
  spectre_reality: {
    tags: ["move", "linked"],
    branches: [{ tags: ["hit", "linked"], requires: ["shard"] }],
  },
  spectre_shadow_step: { tags: ["illusion", "linked"] },
  spectre_spectral_dagger: {
    tags: ["hit", "slow", "haste", "terrain", "area"],
  },
  spirit_breaker_bull_rush: { tags: ["haste", "trigger"] },
  spirit_breaker_bulldoze: {
    tags: ["haste", "resistance"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_spirit_breaker_shield"],
        tags: ["barrier"],
        talentLevel: 20,
      },
    ],
  },
  spirit_breaker_charge_of_darkness: {
    tags: ["dash", "terrain", "stun", "global", "linked"],
  },
  spirit_breaker_greater_bash: {
    tags: ["stun", "push", "hit", "chance"],
    branches: [{ tags: ["push", "multiple"], requires: ["scepter"] }],
  },
  spirit_breaker_nether_strike: {
    tags: ["blink", "hit", "stun", "push", "linked"],
    branches: [{ tags: ["push"], requires: ["scepter"] }],
  },
  spirit_breaker_planar_pocket: {
    tags: ["rescue", "resistance", "either"],
    requires: ["shard"],
  },
  storm_spirit_ball_lightning: {
    tags: ["move", "hit", "area", "cost"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_storm_spirit_4"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  storm_spirit_electric_rave: {
    status: "retired",
    note: "旧授予字段与现有栏位不符，本版魔晶修改超负荷。",
    replacement: "storm_spirit_overload",
  },
  storm_spirit_electric_vortex: {
    tags: ["pull"],
    branches: [{ tags: ["area"], requires: ["scepter"] }],
  },
  storm_spirit_galvanized: { tags: ["persistent", "mana", "trigger"] },
  storm_spirit_overload: {
    tags: ["onHit", "slow", "area", "trigger"],
    branches: [
      { tags: ["friendly", "buffAttack", "attackSpeed"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_storm_spirit_7"],
        tags: ["bounce"],
        talentLevel: 25,
      },
    ],
  },
  storm_spirit_static_remnant: { tags: ["hit", "area", "trap"] },
  sven_gods_strength: { tags: ["attack", "resistance"] },
  sven_great_cleave: { tags: ["cleave", "area"] },
  sven_storm_bolt: {
    tags: ["stun", "hit", "area"],
    wave: true,
    branches: [{ tags: ["castRange", "purge", "move"], requires: ["scepter"] }],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
    strength: {
      stun: {
        field: "bolt_stun_duration",
        hit: "只计一名命中者",
        values: [1, 1.25, 1.5, 1.75],
        cooldown: [21, 18, 15, 12],
        mana: [110, 110, 110, 110],
      },
      damage: {
        field: "AbilityDamage",
        hit: "只计一名命中者",
        values: [80, 160, 240, 320],
      },
    },
  },
  sven_warcry: {
    tags: ["armor", "haste", "area", "friendly"],
    branches: [
      {
        tags: ["widen", "haste", "undispellable", "barrier"],
        requires: ["shard"],
      },
    ],
  },
  sven_wrath_of_god: { tags: ["attack"] },
  techies_focused_detonate: { parent: "techies_mutually_assured_destruction" },
  techies_land_mines: {
    tags: ["hit", "magicLoss", "trap", "area"],
    buildings: ["direct"],
    events: [
      {
        target: "structure",
        phase: "impact",
        tags: ["hit", "area"],
        buildings: ["direct"],
      },
      { target: "hero", phase: "impact", tags: ["hit", "area", "magicLoss"] },
    ],
    strength: {
      structure: {
        field: "damage",
        hit: "地雷合法引爆且建筑在 150 距离内",
        values: [400, 550, 700],
        buildingPct: 30,
        buildingField: "building_damage_pct",
      },
    },
  },
  techies_minefield_sign: {
    tags: ["buffUnit", "invulnerable", "punish", "zone"],
    requires: ["scepter"],
  },
  techies_mutually_assured_destruction: {
    tags: ["hit", "mana", "area", "trigger"],
    branches: [{ tags: ["modify", "linked"], requires: ["shard"] }],
  },
  techies_reactive_tazer: {
    tags: ["disarm", "hit", "purge", "haste", "area", "friendly"],
  },
  techies_reactive_tazer_stop: { parent: "techies_reactive_tazer" },
  techies_squees_scope: {
    status: "retired",
    note: "命石已退出，仅剩旧授予字段。",
  },
  techies_sticky_bomb: {
    tags: ["hit", "slow", "area", "delay"],
    events: [
      {
        target: "hero",
        phase: "impact",
        tags: ["hit", "area", "slow", "delay"],
      },
    ],
  },
  techies_suicide: {
    tags: ["dash", "stun", "hit", "area", "cost"],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "hit", "area"] },
    ],
    strength: {
      stun: {
        field: "stun_duration",
        hit: "落点命中，另有自身损血",
        values: [0.8, 1, 1.2, 1.4],
        cooldown: [40, 35, 30, 25],
        mana: [100, 125, 150, 175],
      },
      damage: {
        field: "damage",
        hit: "落点命中，另有自身损血",
        values: [200, 300, 400, 500],
      },
    },
  },
  templar_assassin_inner_peace: { tags: ["regen", "mana", "trigger"] },
  templar_assassin_meld: {
    tags: ["invisible", "onHit", "armorLoss"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_templar_assassin_7"],
        tags: ["stun"],
        talentLevel: 25,
      },
    ],
  },
  templar_assassin_psi_blades: { tags: ["cleave", "range"] },
  templar_assassin_psionic_trap: {
    tags: ["vision", "slow", "hit", "trap", "area"],
    branches: [{ tags: ["silence"], requires: ["scepter"] }],
  },
  templar_assassin_refraction: {
    tags: ["barrier", "attack"],
    branches: [
      { tags: ["attack", "casting"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_templar_assassin_4"],
        tags: ["dispel"],
        talentLevel: 20,
      },
    ],
  },
  templar_assassin_trap: { parent: "templar_assassin_psionic_trap" },
  templar_assassin_trap_teleport: {
    tags: ["teleport", "channel", "linked"],
    requires: ["scepter"],
    needs: "templar_assassin_psionic_trap",
  },
  terrorblade_conjure_image: { tags: ["illusion"] },
  terrorblade_dark_unity: { tags: ["buffUnit"] },
  terrorblade_demon_zeal: {
    tags: ["attackSpeed", "haste", "regen", "cost"],
    requires: ["shard"],
  },
  terrorblade_metamorphosis: { tags: ["transform", "range", "buffUnit"] },
  terrorblade_reflection: { tags: ["illusion", "slow", "attackSlow", "area"] },
  terrorblade_sunder: {
    tags: ["swapHealth", "either"],
    events: [
      { target: "ally", phase: "activation", tags: ["swapHealth"] },
      { target: "hero", phase: "activation", tags: ["swapHealth"] },
    ],
  },
  terrorblade_terror_wave: {
    tags: ["fear", "hit", "transform", "area"],
    requires: ["scepter"],
  },
  tidehunter_anchor_smash: {
    tags: ["strike", "weaken", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_tidehunter_10"],
        tags: ["building", "modify"],
        buildings: ["attacks"],
        talentLevel: 25,
      },
    ],
    events: [
      { target: "hero", phase: "hit", tags: ["strike", "weaken", "area"] },
      {
        target: "structure",
        phase: "hit",
        tags: ["strike", "building"],
        requires: ["talent:special_bonus_unique_tidehunter_10"],
        buildings: ["attacks"],
      },
    ],
    note: "选择对应的 25 级天赋后，锚击可对建筑造成 50% 伤害。",
  },
  tidehunter_arm_of_the_deep: "unverified",
  tidehunter_dead_in_the_water: {
    tags: ["leash", "slow"],
    requires: ["shard"],
  },
  tidehunter_gush: {
    tags: ["slow", "armorLoss", "hit"],
    branches: [{ tags: ["multiple", "cooldown"], requires: ["scepter"] }],
    strength: {
      damage: {
        field: "gush_damage",
        hit: "仅主目标",
        values: [100, 160, 220, 280],
      },
    },
  },
  tidehunter_kraken_shell: {
    tags: ["damageBlock", "dispel", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_tidehunter_smash_on_blubber"],
        tags: ["modify"],
        talentLevel: 20,
      },
    ],
  },
  tidehunter_leviathans_catch: {
    tags: ["permanent", "toughness", "range", "damageBlock"],
  },
  tidehunter_ravage: {
    tags: ["stun", "hit", "area"],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit", "area"] }],
  },
  tinker_deploy_turrets: {
    tags: ["ward", "push", "hit", "area", "uncontrolled"],
    wave: true,
    branches: [{ tags: ["interval"], requires: ["scepter"] }],
  },
  tinker_eureka: { tags: ["cooldown"] },
  tinker_keen_teleport: {
    tags: ["teleport", "channel"],
    buildings: ["anchor"],
  },
  tinker_laser: {
    tags: ["hit", "blind"],
    branches: [
      { tags: ["percentage", "attributeLoss"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_tinker_4"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
    ],
    strength: {
      damage: {
        field: "laser_damage",
        hit: "仅主目标",
        values: [75, 150, 225, 300],
      },
    },
  },
  tinker_march_of_the_machines: {
    tags: ["dot", "area", "zone"],
    branches: [{ tags: ["heal", "friendly"], requires: ["scepter"] }],
  },
  tinker_rearm: { tags: ["refresh", "channel"] },
  tinker_shrink_ray: "unverified",
  tinker_warp_grenade: {
    tags: ["push", "hit", "root", "weaken"],
    requires: ["shard"],
  },
  tiny_avalanche: {
    tags: ["stun", "multiHit", "area"],
    events: [
      { target: "hero", phase: "hit", tags: ["stun", "multiHit", "area"] },
    ],
  },
  tiny_grow: {
    tags: ["attack", "haste", "armor", "spellAmp", "cost"],
    branches: [
      { tags: ["area", "hit", "slow", "linked"], requires: ["shard"] },
    ],
  },
  tiny_insurmountable: { tags: ["resistance"] },
  tiny_toss: {
    tags: ["displace", "relocate", "hit", "either", "area"],
    buildings: ["direct"],
    branches: [
      {
        tags: ["slow", "widen", "hit", "linked"],
        requires: ["shard"],
        note: "来自长大的魔晶升级，额外伤害和减速发生在落地点。",
      },
      {
        requires: ["talent:special_bonus_unique_tiny_5"],
        tags: ["modify"],
        talentLevel: 20,
      },
      {
        requires: ["talent:special_bonus_unique_tiny_2"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
    events: [
      {
        target: "structure",
        phase: "impact",
        tags: ["hit", "area"],
        buildings: ["direct"],
      },
      { target: "hero", phase: "impact", tags: ["hit", "area"] },
      { target: "ally", phase: "activation", tags: ["relocate"] },
    ],
    strength: {
      damage: {
        field: "toss_damage",
        hit: "一次落地伤害",
        values: [90, 180, 270, 360],
      },
      structure: {
        field: "toss_damage",
        hit: "落地范围覆盖建筑，按说明的 33% 估算",
        values: [90, 180, 270, 360],
        buildingPct: 33,
        buildingEvidence: "DOTA_Tooltip_ability_tiny_toss_Note1",
      },
    },
  },
  tiny_toss_tree: {
    tags: ["strike", "cleave", "area"],
    needs: "tiny_tree_grab",
    wave: true,
    branches: [
      {
        tags: ["slow", "widen", "hit", "linked"],
        requires: ["shard"],
        note: "来自长大的魔晶升级，额外伤害和减速发生在落地点。",
      },
    ],
  },
  tiny_tree_channel: {
    tags: ["multiHit", "area", "channel", "trees"],
    requires: ["scepter"],
  },
  tiny_tree_grab: {
    tags: ["buffAttack", "range", "attack", "cleave", "trees"],
    buildings: ["attacks"],
  },
  treant_eyes_in_the_forest: { tags: ["vision", "trees"], requires: ["shard"] },
  treant_leech_seed: {
    tags: ["root", "disarm", "heal", "onHit"],
    events: [
      { target: "hero", phase: "attack", tags: ["root", "disarm", "onHit"] },
      { target: "ally", phase: "hit", tags: ["heal"] },
    ],
    strength: {
      root: {
        field: "duration",
        hit: "仅计第一次缠绕",
        values: [0.75, 1, 1.25, 1.5],
      },
    },
  },
  treant_living_armor: {
    tags: ["heal", "damageBlock", "friendly"],
    buildings: ["defend"],
    branches: [
      { tags: ["damageBlock", "trigger"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_treant_7"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
    ],
    events: [
      {
        target: "structure",
        phase: "activation",
        tags: ["heal", "damageBlock"],
        buildings: ["defend"],
      },
      {
        target: "ally",
        phase: "activation",
        tags: ["heal", "damageBlock", "friendly"],
      },
    ],
  },
  treant_natures_grasp: { tags: ["slow", "hit", "area", "zone"] },
  treant_natures_guise: { tags: ["terrain", "haste", "invisible", "trees"] },
  treant_overgrowth: {
    tags: ["root", "dot", "disarm", "area"],
    branches: [
      {
        tags: ["cooldown", "transform", "phase", "stats", "cleave"],
        requires: ["scepter"],
      },
    ],
  },
  treant_super_bloom: {
    status: "retired",
    note: "缺少可用栏位，本版神杖升级疯狂生长。",
    replacement: "treant_overgrowth",
  },
  troll_warlord_battle_trance: {
    tags: [
      "survive",
      "lifesteal",
      "attackSpeed",
      "resistance",
      "haste",
      "dispel",
      "cost",
    ],
  },
  troll_warlord_berserkers_rage: {
    tags: ["root", "slow", "attackSlow", "haste", "chance"],
  },
  troll_warlord_fervor: {
    tags: ["attackSpeed", "trigger"],
    branches: [{ tags: ["strike", "chance"], requires: ["shard"] }],
  },
  troll_warlord_scepter: "unverified",
  troll_warlord_switch_stance: { tags: ["stance", "interval", "armor"] },
  troll_warlord_whirling_axes_melee: {
    tags: ["hit", "blind", "area"],
    branches: [
      { tags: ["dispel", "cooldown", "discount"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_troll_warlord_6"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  troll_warlord_whirling_axes_ranged: {
    tags: ["hit", "slow", "area"],
    wave: true,
    branches: [
      { tags: ["purge", "cooldown", "discount"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_troll_warlord_6"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  tusk_bitter_chill: { tags: ["attackSlow", "aura"] },
  tusk_drinking_buddies: {
    tags: ["relocate", "move", "haste", "armor", "friendly"],
    requires: ["shard"],
  },
  tusk_ice_shards: {
    tags: ["block", "hit", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_tusk_shard_dps"],
        tags: ["slow", "dot"],
        talentLevel: 25,
      },
    ],
  },
  tusk_launch_snowball: { parent: "tusk_snowball" },
  tusk_snowball: {
    tags: ["dash", "relocate", "stun", "hit", "area"],
    wave: true,
  },
  tusk_tag_team: { tags: ["amplify", "slow", "aura"] },
  tusk_walrus_kick: {
    tags: ["push", "stun", "hit", "slow"],
    requires: ["scepter"],
  },
  tusk_walrus_punch: {
    tags: ["crit", "onHit", "lift"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_tusk_4"],
        tags: ["modify"],
        talentLevel: 25,
      },
    ],
  },
  undying_ceaseless_dirge: { tags: ["revive", "trigger"] },
  undying_decay: {
    tags: ["steal", "hit", "area"],
    branches: [{ tags: ["steal"], requires: ["scepter"] }],
  },
  undying_flesh_golem: {
    tags: ["transform", "stats", "haste", "slow", "amplify", "summon"],
  },
  undying_soul_rip: {
    tags: ["heal", "hit", "either"],
    events: [
      { target: "ally", phase: "hit", tags: ["heal"] },
      { target: "hero", phase: "hit", tags: ["hit"] },
    ],
  },
  undying_tombstone: {
    tags: ["summon", "slow", "zone"],
    branches: [
      { tags: ["friendly", "rescue", "conceal"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_undying_3"],
        tags: ["summon", "trigger"],
        talentLevel: 25,
      },
    ],
  },
  ursa_earthshock: {
    tags: ["hit", "slow", "jump", "area"],
    branches: [
      { tags: ["stack", "linked"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_ursa_3"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  ursa_enrage: {
    tags: ["mitigate", "resistance", "dispel"],
    branches: [{ tags: ["cooldown", "casting"], requires: ["scepter"] }],
  },
  ursa_fury_swipes: { tags: ["onHit", "trigger"] },
  ursa_maul: { tags: ["attack", "trigger"] },
  ursa_overpower: { tags: ["attackSpeed", "resistance"] },
  vengefulspirit_command_aura: {
    tags: ["attack", "aura", "friendly"],
    branches: [{ tags: ["illusion", "grant", "swap"], requires: ["scepter"] }],
  },
  vengefulspirit_magic_missile: {
    tags: ["stun", "hit"],
    branches: [{ tags: ["bounce"], requires: ["shard"] }],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "magic_missile_stun",
        hit: "一次弹道命中",
        values: [1.2, 1.4, 1.6, 1.8],
        cooldown: [14, 13, 12, 11],
        mana: [90, 95, 100, 105],
      },
      damage: {
        field: "magic_missile_damage",
        hit: "一次弹道命中",
        values: [100, 180, 260, 340],
      },
    },
  },
  vengefulspirit_nether_swap: {
    tags: [
      "swap",
      "interrupt",
      "barrier",
      "hit",
      "relocate",
      "displace",
      "either",
    ],
  },
  vengefulspirit_retribution: { tags: ["modify", "amplify", "trigger"] },
  vengefulspirit_wave_of_terror: {
    tags: ["weaken", "armorLoss", "vision", "area"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_vengeful_spirit_wave_of_terror_steal",
        ],
        tags: ["steal"],
        talentLevel: 20,
      },
    ],
  },
  venomancer_noxious_plague: {
    tags: ["dot", "percentage", "slow", "multiple"],
    wave: true,
    branches: [{ tags: ["cooldown", "magicLoss"], requires: ["scepter"] }],
  },
  venomancer_plague_ward: {
    tags: ["ward", "dot", "slow"],
    buildings: ["units"],
  },
  venomancer_poison_sting: {
    tags: ["dot", "slow"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_venomancer_poisonsting_regen_reduction",
        ],
        tags: ["antiHeal"],
        talentLevel: 10,
      },
    ],
  },
  venomancer_snakebite: {
    tags: ["dot", "punish"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_venomancer_5"],
        tags: ["undispellable"],
        talentLevel: 25,
      },
    ],
  },
  venomancer_venomous_gale: {
    tags: ["dot", "hit", "slow", "area"],
    branches: [{ tags: ["castRange", "ward"], requires: ["shard"] }],
  },
  viper_corrosive_skin: {
    tags: ["retaliate", "attackSlow", "resistance"],
    branches: [
      { tags: ["attackSlow", "resistance", "dot"], requires: ["scepter"] },
    ],
  },
  viper_nethertoxin: {
    tags: ["dot", "attackSlow", "area", "zone"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_viper_nethertoxin_radius"],
        tags: ["widen"],
        talentLevel: 25,
      },
    ],
  },
  viper_nose_dive: {
    tags: ["dash", "dot", "attackSlow", "area", "linked"],
    requires: ["scepter"],
  },
  viper_poison_attack: {
    tags: ["dot", "slow", "magicLoss"],
    branches: [
      {
        tags: ["quantity", "armorLoss", "building"],
        requires: ["shard"],
        buildings: ["attacks"],
      },
    ],
  },
  viper_predator: { tags: ["onHit", "trigger"] },
  viper_viper_strike: { tags: ["breakPassive", "slow", "attackSlow", "dot"] },
  visage_grave_chill: {
    tags: ["steal", "attackSlow", "slow", "haste", "attackSpeed"],
  },
  visage_gravekeepers_cloak: {
    tags: ["mitigate", "cooperate"],
    branches: [
      {
        tags: ["transform", "stun", "area", "hit", "heal", "invulnerable"],
        requires: ["shard"],
      },
    ],
  },
  visage_silent_as_the_grave: {
    tags: ["terrain", "haste", "attack"],
    branches: [
      { tags: ["haste", "attack", "invisible"], requires: ["scepter"] },
    ],
  },
  visage_soul_assumption: {
    tags: ["hit", "resource"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_visage_3"],
        tags: ["quantity"],
        talentLevel: 15,
      },
    ],
  },
  visage_stone_form_self_cast: { parent: "visage_summon_familiars_stone_form" },
  visage_summon_familiars: { tags: ["summon", "cooperate", "linked"] },
  visage_summon_familiars_stone_form: {
    tags: ["stun", "hit", "invulnerable", "regen", "area"],
  },
  void_spirit_aether_remnant: {
    tags: ["pull", "hit", "trap"],
    branches: [{ tags: ["trueSight", "dot"], requires: ["shard"] }],
  },
  void_spirit_astral_step: {
    tags: ["move", "strike", "slow", "hit", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_void_spirit_8"],
        tags: ["crit"],
        talentLevel: 25,
      },
    ],
  },
  void_spirit_dissimilate: {
    tags: ["move", "hit", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_void_spirit_3"],
        tags: ["root"],
        talentLevel: 25,
      },
      {
        requires: [
          "talent:special_bonus_unique_void_spirit_dissimilate_outerring",
        ],
        tags: ["widen"],
        talentLevel: 20,
      },
    ],
  },
  void_spirit_intrinsic_edge: {
    tags: ["stats", "attack", "regen", "attackSpeed"],
  },
  void_spirit_resonant_pulse: {
    tags: ["barrier", "hit", "area"],
    branches: [{ tags: ["silence", "quantity"], requires: ["scepter"] }],
  },
  warlock_eldritch_summoning: {
    tags: ["summon", "hit", "trigger"],
    branches: [{ tags: ["toughness", "enhance"], requires: ["shard"] }],
  },
  warlock_fatal_bonds: { tags: ["amplify", "multiple"] },
  warlock_rain_of_chaos: {
    tags: ["summon", "stun", "area"],
    branches: [
      { tags: ["quantity"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_warlock_1"],
        tags: ["mitigate"],
        talentLevel: 20,
      },
    ],
    events: [
      { target: "hero", phase: "impact", tags: ["stun", "area"] },
      { target: "unit", phase: "activation", tags: ["summon"] },
    ],
  },
  warlock_shadow_word: {
    tags: ["heal", "hit", "area", "either"],
    wave: true,
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "area"] },
      { target: "hero", phase: "hit", tags: ["hit", "area"] },
    ],
  },
  warlock_upheaval: {
    tags: ["slow", "dot", "area", "channel", "zone"],
    branches: [
      { tags: ["summon", "hit"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_warlock_10"],
        tags: ["friendly", "attackSpeed"],
        talentLevel: 15,
      },
    ],
  },
  weaver_geminate_attack: {
    tags: ["strike", "onHit"],
    branches: [{ tags: ["multiple"], requires: ["shard"] }],
  },
  weaver_shukuchi: {
    tags: ["haste", "invisible", "hit"],
    branches: [{ tags: ["strike", "multiple", "delay"], requires: ["shard"] }],
  },
  weaver_the_swarm: { tags: ["summon", "armorLoss", "multiple"] },
  weaver_threads_of_fate: { tags: ["slow", "attack", "trigger"] },
  weaver_time_lapse: {
    tags: ["rewind", "returnToOrigin", "dispel"],
    branches: [
      {
        tags: ["rewind", "relocate", "friendly", "rescue"],
        requires: ["scepter"],
      },
    ],
  },
  windrunner_focusfire: {
    tags: ["attackSpeed", "cost"],
    buildings: ["attacks"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_windranger_2"],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  windrunner_focusfire_cancel: { parent: "windrunner_focusfire" },
  windrunner_gale_force: { tags: ["push", "area"], requires: ["shard"] },
  windrunner_powershot: {
    tags: ["hit", "slow", "area", "charge", "trees"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_windranger_7"],
        tags: ["execute"],
        talentLevel: 25,
      },
    ],
    strength: {
      damage: {
        field: "powershot_damage",
        hit: "蓄满后命中首个目标",
        values: [170, 270, 370, 470],
      },
    },
  },
  windrunner_shackleshot: { tags: ["stun", "trigger", "trees"] },
  windrunner_tailwind: {
    tags: ["haste", "trigger"],
    branches: [{ tags: ["extend", "undispellable"], requires: ["scepter"] }],
  },
  windrunner_windrun: { tags: ["haste", "evade"] },
  winter_wyvern_arctic_burn: {
    tags: ["buffAttack", "range", "terrain", "slow", "dot", "percentage"],
    branches: [{ tags: ["haste", "cost"], requires: ["scepter"] }],
  },
  winter_wyvern_cold_embrace: {
    tags: ["heal", "physicalImmunity", "friendly", "cost"],
    branches: [{ tags: ["cooldown", "attack"], requires: ["shard"] }],
  },
  winter_wyvern_eldwurms_edda: { tags: ["item", "levels", "stats"] },
  winter_wyvern_splinter_blast: {
    tags: ["hit", "slow", "area"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_winter_wyvern_4"],
        tags: ["stun"],
        talentLevel: 25,
      },
    ],
  },
  winter_wyvern_winters_curse: { tags: ["force", "freeze", "purge", "area"] },
  wisp_equilibrium: { tags: ["spellAmp", "regen", "trigger"] },
  wisp_overcharge: {
    tags: ["attackSpeed", "spellAmp", "regen", "friendly", "linked"],
  },
  wisp_relocate: {
    tags: ["teleport", "relocate", "returnToOrigin", "global", "friendly"],
  },
  wisp_spirits: {
    tags: ["multiHit", "area", "zone"],
    branches: [{ tags: ["slow", "modify"], requires: ["scepter"] }],
  },
  wisp_spirits_in: { parent: "wisp_spirits" },
  wisp_spirits_out: { parent: "wisp_spirits" },
  wisp_tether: {
    tags: ["regen", "mana", "haste", "slow", "friendly"],
    branches: [
      { tags: ["hit", "heal"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_wisp_4"],
        tags: ["strike"],
        talentLevel: 25,
      },
    ],
  },
  wisp_tether_break: { parent: "wisp_tether" },
  witch_doctor_death_ward: {
    tags: ["ward", "channel"],
    branches: [{ tags: ["bounce"], requires: ["scepter"] }],
  },
  witch_doctor_gris_gris: { tags: ["item", "gold", "trigger"] },
  witch_doctor_maledict: {
    tags: ["dot", "percentage", "area"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_witch_doctor_maledict_spread"],
        tags: ["hit", "area"],
        talentLevel: 20,
      },
    ],
  },
  witch_doctor_paralyzing_cask: { tags: ["stun", "bounce", "hit"], wave: true },
  witch_doctor_voodoo_restoration: { tags: ["heal", "area", "friendly"] },
  witch_doctor_voodoo_switcheroo: {
    tags: ["transform", "conceal", "multiHit"],
    requires: ["shard"],
  },
  zuus_arc_lightning: {
    tags: ["bounce", "hit", "multiple"],
    wave: true,
    strength: {
      damage: {
        field: "arc_damage",
        hit: "仅主目标",
        values: [105, 130, 155, 180],
      },
    },
  },
  zuus_cloud: { tags: ["multiHit", "global", "zone"], requires: ["scepter"] },
  zuus_heavenly_jump: {
    tags: ["jump", "slow", "attackSlow", "vision", "hit"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_zeus_jump_charges"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  zuus_lightning_bolt: {
    tags: ["hit", "stun", "vision", "trueSight"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_zeus_5"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
    ],
    events: [{ target: "hero", phase: "hit", tags: ["stun", "hit"] }],
    strength: {
      stun: {
        field: "ministun_duration",
        hit: "只计命中时的短晕",
        values: [0.35, 0.35, 0.35, 0.35],
        cooldown: [6, 6, 6, 6],
        mana: [120, 125, 130, 135],
      },
      damage: {
        field: "damage",
        hit: "只计命中时的短晕",
        values: [140, 220, 300, 380],
      },
    },
  },
  zuus_lightning_hands: {
    tags: ["buffAttack", "attackSpeed", "bounce"],
    requires: ["shard"],
    wave: true,
  },
  zuus_static_field: { tags: ["percentage", "trigger"] },
  zuus_thundergods_wrath: { tags: ["hit", "trueSight", "global"] },
};
