import type { PurposeChanges } from "./definitions";

export const changes6993: PurposeChanges = {
  abaddon_aphotic_shield: {
    tags: ["barrier", "dispel", "hit", "area", "friendly"],
    branches: [
      { tags: ["retaliate", "area"], requires: ["shard"] },
      {
        requires: ["talent:special_bonus_unique_abaddon_2"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  abaddon_borrowed_time: { tags: ["heal", "dispel", "trigger"] },
  abaddon_death_coil: {
    tags: ["heal", "haste", "hit", "slow", "either", "cost"],
    branches: [{ tags: ["area", "strike", "onHit"], requires: ["scepter"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "haste"] },
      { target: "hero", phase: "hit", tags: ["hit", "slow"] },
    ],
    note: "对友军治疗和加速，对敌军伤害和减速。",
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
  abyssal_underlord_raid_boss: {
    tags: ["barrier", "haste", "friendly", "trigger"],
  },
  alchemist_berserk_potion: {
    tags: [
      "attackSpeed",
      "haste",
      "regen",
      "dispel",
      "friendly",
      "undispellable",
    ],
    requires: ["shard"],
  },
  ancient_apparition_bone_chill: {
    tags: ["attributeLoss", "trigger"],
    branches: [
      { tags: ["enhance"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_ancient_apparition_bone_chill"],
        tags: ["slow"],
        talentLevel: 15,
      },
    ],
  },
  ancient_apparition_cold_feet: {
    tags: ["stun", "slow", "dot", "delay", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_ancient_apparition_1"],
        tags: ["area", "widen"],
        talentLevel: 25,
      },
      {
        requires: ["talent:special_bonus_unique_ancient_apparition_3"],
        tags: ["leash"],
        talentLevel: 20,
      },
    ],
  },
  beastmaster_drums_of_slom: {
    status: "retired",
    note: "移除斯洛姆战鼓，神杖改为召唤远古雷肤兽。",
    lastBuild: "6944",
    replacement: "beastmaster_summon_thunderhide",
  },
  beastmaster_summon_thunderhide: {
    tags: ["summon", "hit", "slow", "aura"],
    requires: ["scepter"],
  },
  bloodseeker_rupture: {
    tags: ["punish", "hit", "percentage"],
    branches: [
      { tags: ["quantity", "cooldown", "enhance"], requires: ["scepter"] },
    ],
  },
  brewmaster_primal_split: {
    tags: ["clone", "survive", "pull"],
    buildings: ["units"],
    branches: [
      { tags: ["levels", "buffUnit", "modify"], requires: ["scepter"] },
    ],
    note: "建筑附伤来自大地战士，牵引来自烈火战士。",
  },
  chaos_knight_armageddon: {
    tags: ["haste", "dash", "terrain", "trigger"],
    note: "冲锋需要由混沌之军主动产生的存活幻象。",
  },
  chaos_knight_armageddons_flank_end: { parent: "chaos_knight_armageddon" },
  chaos_knight_fundamental_forging: {
    status: "retired",
    note: "先天技能被天劫前进替换。",
    lastBuild: "6944",
    replacement: "chaos_knight_armageddon",
  },
  chen_holy_persuasion: {
    tags: ["dominate", "gold", "relocate"],
    branches: [
      { tags: ["quantity", "levels", "dominate"], requires: ["shard"] },
    ],
  },
  chen_zealot: { tags: ["buffUnit", "attack", "haste", "revive"] },
  dazzle_innate_weave: {
    tags: ["armor", "armorLoss", "either", "area"],
    events: [
      { target: "ally", phase: "hit", tags: ["armor", "area"] },
      { target: "hero", phase: "hit", tags: ["armorLoss", "area"] },
    ],
  },
  dazzle_nothl_projection: {
    tags: ["transform", "invulnerable", "modify"],
    branches: [{ tags: ["castRange"], requires: ["shard"] }],
  },
  dazzle_poison_touch: {
    tags: ["dot", "slow", "multiple"],
    wave: true,
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_dazzle_poison_touch_undispellable",
        ],
        tags: ["undispellable"],
        talentLevel: 25,
      },
    ],
  },
  dazzle_through_the_realm: {
    tags: ["move", "linked"],
    requires: ["shard"],
    needs: "dazzle_nothl_projection",
    note: "仅在虚无投影期间可用，身体被缠绕或束缚时无法使用。",
  },
  death_prophet_carrion_swarm: {
    tags: ["hit", "area"],
    wave: true,
    branches: [{ tags: ["quantity", "slow"], requires: ["shard"] }],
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
    branches: [
      {
        requires: ["talent:special_bonus_unique_death_prophet_4"],
        tags: ["resistance"],
        talentLevel: 25,
      },
    ],
  },
  death_prophet_spirit_siphon: {
    tags: ["dot", "heal"],
    branches: [
      { tags: ["steal", "attackSlow", "percentage"], requires: ["scepter"] },
    ],
  },
  death_prophet_witchcraft: {
    tags: ["onHit", "heal", "haste", "scales"],
    buildings: ["direct"],
    note: "普攻触发的恶灵对建筑造成 50% 伤害。",
  },
  disruptor_kinetic_field: {
    tags: ["block", "zone"],
    branches: [{ tags: ["push", "linked"], requires: ["shard"] }],
  },
  elder_titan_momentum: {
    tags: ["armor"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_elder_titan_momentum_attack_speed",
        ],
        tags: ["attackSpeed"],
        talentLevel: 25,
      },
    ],
  },
  enigma_malefice: {
    tags: ["stun", "multiHit"],
    branches: [
      {
        tags: ["extend", "summon"],
        requires: ["shard"],
        target: "hero",
        note: "仅敌方英雄每次被眩晕时生成虚灵体。",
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
    ],
  },
  furion_curse_of_the_forest: {
    tags: ["dot", "slow", "cooperate"],
    requires: ["shard"],
  },
  furion_teleportation: {
    tags: ["teleport", "global"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_furion_3"],
        tags: ["cooldown"],
        talentLevel: 25,
      },
    ],
  },
  hoodwink_scurry: { tags: ["haste", "phase", "trees"] },
  juggernaut_blade_fury: {
    tags: ["dot", "debuffImmunity", "resistance", "dispel", "area"],
    branches: [
      { tags: ["strike"], requires: ["scepter"] },
      {
        requires: [
          "talent:special_bonus_unique_juggernaut_blade_fury_movespeed",
        ],
        tags: ["haste"],
        talentLevel: 15,
      },
    ],
  },
  juggernaut_swift_slash: {
    status: "retired",
    note: "迅风斩不再由神杖授予，神杖改为升级剑刃风暴。",
    lastBuild: "6944",
    replacement: "juggernaut_blade_fury",
  },
  legion_commander_moment_of_courage: {
    tags: ["retaliate", "lifesteal"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_legion_commander_moment_of_courage_crit",
        ],
        tags: ["crit"],
        talentLevel: 25,
      },
    ],
  },
  leshrac_diabolic_edict: {
    tags: ["multiHit", "area", "zone"],
    wave: true,
    buildings: ["direct"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_leshrac_7"],
        tags: ["quantity"],
        talentLevel: 25,
      },
    ],
  },
  leshrac_greater_lightning_storm: {
    tags: ["disarm", "purge", "dispel", "area"],
    requires: ["scepter"],
  },
  life_stealer_infest: {
    tags: ["conceal", "regen", "dominate", "hit", "dispel"],
    branches: [
      {
        tags: ["strike", "regen", "castRange", "cooldown"],
        requires: ["scepter"],
      },
      { tags: ["dot", "linked", "slow"], requires: ["shard"] },
    ],
  },
  lina_flame_cloak: {
    tags: ["terrain", "spellAmp", "resistance"],
    requires: ["scepter"],
  },
  lone_druid_spirit_bear_summon_druid: {
    tags: ["survive", "revive", "trigger"],
    requires: ["scepter"],
    needs: "lone_druid_spirit_bear",
    carrier: "bear",
    note: "由存活且在范围内的熊灵储存灵魂后施放。",
  },
  lycan_apex_predator: {
    status: "retired",
    note: "先天技能被狼群猎手替换。",
    lastBuild: "6944",
    replacement: "lycan_pack_hunter",
  },
  lycan_pack_hunter: {
    tags: ["onHit", "lifesteal", "reveal", "cooperate", "trigger"],
    note: "由狼人及其控制的单位施加标记。",
  },
  lycan_wolf_bite: {
    tags: ["grant", "transform", "friendly"],
    requires: ["scepter"],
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
        values: [90, 160, 230, 300],
      },
    },
  },
  meepo_divided_we_stand: {
    tags: ["clone"],
    branches: [
      { tags: ["relocate", "linked", "redirect", "cost"], requires: ["shard"] },
    ],
  },
  meepo_fling_release: {
    tags: ["relocate", "slow", "hit", "area", "redirect"],
    requires: ["shard"],
    needs: "meepo_divided_we_stand",
    wave: true,
    note: "需先抓起另一个米波或非英雄单位。仅抓起米波时分摊伤害。",
  },
  meepo_megameepo: {
    status: "retired",
    note: "超大米波形态已移除，神杖改为授予掘地。",
    lastBuild: "6944",
    replacement: "meepo_petrify",
  },
  meepo_megameepo_fling: {
    status: "retired",
    note: "超大米波已经移除，新摔扔通过魔晶获得。",
    lastBuild: "6944",
    replacement: "meepo_fling_release",
  },
  meepo_petrify: {
    tags: ["invulnerable", "dispel", "heal"],
    requires: ["scepter"],
  },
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
        values: [0.75, 1, 1.25, 1.5],
        cooldown: [24, 20, 16, 12],
        mana: [85, 90, 95, 100],
      },
    },
  },
  morphling_replicate: {
    tags: ["learn", "transform", "stats"],
    branches: [{ tags: ["recast", "multiple"], requires: ["scepter"] }],
  },
  nevermore_dark_lord: { tags: ["armorLoss", "magicLoss", "aura"] },
  nevermore_frenzy: {
    tags: ["attackSpeed", "haste", "resource"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_nevermore_frenzy_castspeed"],
        tags: ["casting"],
        talentLevel: 25,
      },
      {
        requires: [
          "talent:special_bonus_unique_nevermore_frenzy_heal_per_soul",
        ],
        tags: ["heal"],
        talentLevel: 15,
      },
    ],
  },
  nevermore_requiem: {
    tags: ["hit", "fear", "slow", "area"],
    branches: [
      { tags: ["cooldown", "heal", "multiHit"], requires: ["scepter"] },
    ],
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
      "linked",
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
        values: [1.25, 1.5, 1.75, 2],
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
  nyx_assassin_jolt: { tags: ["percentage", "burn"] },
  nyx_assassin_neuro_sting: {
    status: "retired",
    note: "先天技能被圣甲虫代谢替换。",
    lastBuild: "6944",
    replacement: "nyx_assassin_scarab_metabolism",
  },
  nyx_assassin_scarab_metabolism: {
    tags: ["regen", "mana", "haste", "trigger"],
  },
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
        cooldown: [14, 12, 10, 8],
        mana: [85, 95, 105, 115],
      },
      damage: {
        field: "fireblast_damage",
        hit: "单次命中，不计多重施法",
        values: [100, 150, 200, 250],
      },
    },
  },
  phantom_assassin_blur: {
    tags: ["conceal", "invisible", "untargetable", "dodge", "haste"],
    branches: [{ tags: ["cooldown", "trigger"], requires: ["shard"] }],
  },
  pudge_meat_hook: {
    tags: ["pull", "hit", "relocate", "either"],
    branches: [{ tags: ["castRange", "hit"], requires: ["shard"] }],
    events: [
      { target: "ally", phase: "hit", tags: ["relocate"] },
      { target: "hero", phase: "hit", tags: ["pull", "hit"] },
    ],
  },
  pugna_decrepify: {
    tags: ["disarm", "amplify", "ethereal", "healingAmp", "either"],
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
    branches: [{ tags: ["multiple", "linked"], requires: ["shard"] }],
  },
  pugna_oblivion_savant: {
    tags: ["modify", "permanent", "spellAmp"],
    branches: [{ tags: ["recast", "quantity"], requires: ["scepter"] }],
  },
  sandking_burrowstrike: {
    tags: ["stun", "move", "hit", "area"],
    wave: true,
    branches: [
      {
        tags: ["delay", "castRange", "multiHit", "linked"],
        requires: ["scepter"],
      },
    ],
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
  sandking_epicenter: {
    tags: ["multiHit", "slow", "area"],
    branches: [{ tags: ["trigger"], requires: ["shard"] }],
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
        values: [1.2, 1.4, 1.6, 1.8],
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
  skeleton_king_reincarnation: {
    tags: ["revive", "slow", "summon", "area"],
    branches: [
      { tags: ["cooldown"], requires: ["scepter"] },
      {
        requires: ["talent:special_bonus_unique_wraith_king_4"],
        tags: ["stun", "hit", "slow", "linked", "trigger"],
        target: "hero",
        note: "复生时对 600 范围内的敌方英雄发射冥火爆击。",
        talentLevel: 25,
      },
    ],
  },
  skywrath_mage_shield_of_the_scion: { tags: ["barrier", "stats", "trigger"] },
  snapfire_scatterblast: {
    tags: ["hit", "slow", "area"],
    wave: true,
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_snapfire_scatterblast_knockback",
        ],
        tags: ["push", "extend"],
        talentLevel: 20,
      },
    ],
  },
  special_bonus_agility_10: null,
  special_bonus_all_stats_7: { modifies: ["stats"] },
  special_bonus_attack_damage_15: null,
  special_bonus_attack_damage_20: { modifies: ["attack"] },
  special_bonus_attack_damage_35: { modifies: ["attack"] },
  special_bonus_attack_speed_40: { modifies: ["attackSpeed"] },
  special_bonus_attack_speed_50: null,
  special_bonus_cleave_100: null,
  special_bonus_cleave_40: { modifies: ["cleave"] },
  special_bonus_hp_150: null,
  special_bonus_hp_regen_3: null,
  special_bonus_mp_150: { modifies: ["manaPool"] },
  special_bonus_spell_aoe_100: null,
  special_bonus_spell_aoe_50: { modifies: ["widen"] },
  special_bonus_strength_25: { modifies: ["stats"] },
  special_bonus_strength_30: null,
  special_bonus_strength_6: { modifies: ["stats"] },
  special_bonus_unique_abaddon_2: { modifies: ["quantity"] },
  special_bonus_unique_abaddon_4: { modifies: ["extend"] },
  special_bonus_unique_abaddon_6: { modifies: ["antiHeal"] },
  special_bonus_unique_abaddon_7: { modifies: ["castRange"] },
  special_bonus_unique_abaddon_immolation: null,
  special_bonus_unique_ancient_apparition_3: { modifies: ["leash"] },
  special_bonus_unique_ancient_apparition_bone_chill: { modifies: ["slow"] },
  special_bonus_unique_ancient_apparition_cold_feet_dps: null,
  special_bonus_unique_antimage_4: { modifies: ["resistance"] },
  special_bonus_unique_antimage_6: null,
  special_bonus_unique_antimage_counterspell_reflect_duration: {
    modifies: ["casting"],
  },
  special_bonus_unique_antimage_mana_break_damage: { modifies: ["hit"] },
  special_bonus_unique_antimage_manavoid_aoe: null,
  special_bonus_unique_arc_warden_8: null,
  special_bonus_unique_chen_5: { modifies: ["attack", "spellAmp"] },
  special_bonus_unique_clinkz_9: null,
  special_bonus_unique_clinkz_skeletons: { modifies: ["summon"] },
  special_bonus_unique_clockwerk_battery_assault_duration: {
    modifies: ["extend"],
  },
  special_bonus_unique_dark_seer_2: { modifies: ["cooldown"] },
  special_bonus_unique_dark_seer_5: null,
  special_bonus_unique_dazzle_4: null,
  special_bonus_unique_dazzle_nothl_projection_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_dazzle_nothl_projection_duration: null,
  special_bonus_unique_dazzle_poison_touch_attack_range_bonus: null,
  special_bonus_unique_dazzle_poison_touch_undispellable: {
    modifies: ["undispellable"],
  },
  special_bonus_unique_dazzle_shadow_wave_cast_range: {
    modifies: ["castRange"],
  },
  special_bonus_unique_dazzle_shallow_grave_duration: { modifies: ["extend"] },
  special_bonus_unique_death_prophet_2: { modifies: ["quantity"] },
  special_bonus_unique_death_prophet_3: null,
  special_bonus_unique_death_prophet_4: { modifies: ["resistance"] },
  special_bonus_unique_death_prophet_crypt_swarm_damage: { modifies: ["hit"] },
  special_bonus_unique_death_prophet_exorcism_duration_on_kill: null,
  special_bonus_unique_furion_4: null,
  special_bonus_unique_furion_force_of_nature_treants: { modifies: ["summon"] },
  special_bonus_unique_furion_teleportation_barrier: null,
  special_bonus_unique_gyrocopter_4: { modifies: ["haste"] },
  special_bonus_unique_gyrocopter_flak_cannon_bonus_damage: null,
  special_bonus_unique_juggernaut: null,
  special_bonus_unique_juggernaut_blade_fury_cooldown: {
    modifies: ["cooldown"],
  },
  special_bonus_unique_legion_commander_7: null,
  special_bonus_unique_legion_commander_9: null,
  special_bonus_unique_legion_commander_moment_of_courage_crit: {
    modifies: ["crit"],
  },
  special_bonus_unique_legion_commander_overwhelming_odds_attack_speed: {
    modifies: ["attackSpeed"],
  },
  special_bonus_unique_lina_4: { modifies: ["castRange"] },
  special_bonus_unique_lion_11: { modifies: ["burn"] },
  special_bonus_unique_lycan_4: { modifies: ["onHit"] },
  special_bonus_unique_mars_bulwark_damage_reduction: {
    modifies: ["mitigate"],
  },
  special_bonus_unique_mars_rebuke_radius: null,
  special_bonus_unique_medusa_gorgons_grasp_duration: { modifies: ["extend"] },
  special_bonus_unique_medusa_gorgons_grasp_volleys: null,
  special_bonus_unique_muerta_calling_hp_regen: null,
  special_bonus_unique_muerta_the_calling_slow: { modifies: ["slow"] },
  special_bonus_unique_naga_siren_3: null,
  special_bonus_unique_naga_siren_eelskin_evasion: { modifies: ["evade"] },
  special_bonus_unique_nevermore_3: { modifies: ["armorLoss", "magicLoss"] },
  special_bonus_unique_nevermore_4: null,
  special_bonus_unique_nevermore_6: { modifies: ["fear", "slow"] },
  special_bonus_unique_nevermore_frenzy_heal_per_soul: { modifies: ["heal"] },
  special_bonus_unique_nyx: null,
  special_bonus_unique_nyx_assassin_scarab_metabolism: {
    modifies: ["enhance"],
  },
  special_bonus_unique_pugna_1: { modifies: ["dot", "heal"] },
  special_bonus_unique_pugna_6: { modifies: ["cooldown"] },
  special_bonus_unique_sand_king_8: { modifies: ["cooldown"] },
  special_bonus_unique_skywrath_scion_shield_barrier: { modifies: ["barrier"] },
  special_bonus_unique_snapfire_firesnap_cookie_additional_charge: null,
  special_bonus_unique_snapfire_scatterblast_knockback: {
    modifies: ["push", "extend"],
  },
  special_bonus_unique_techies_3: null,
  special_bonus_unique_techies_4: { modifies: ["stun"] },
  special_bonus_unique_techies_6: { modifies: ["quantity"] },
  special_bonus_unique_underlord_7: { modifies: ["haste", "barrier"] },
  special_bonus_unique_venomancer_4: null,
  special_bonus_unique_venomancer_plague_damage: { modifies: ["percentage"] },
  special_bonus_unique_warlock_7: { modifies: ["haste", "slow"] },
  special_bonus_unique_warlock_shadow_word_damage: {
    modifies: ["hit", "heal"],
  },
  special_bonus_unique_warlock_upheaval_aoe: null,
  special_bonus_unique_weaver_threads_of_fate_damage: { modifies: ["attack"] },
  techies_sticky_bomb: {
    tags: ["hit", "slow", "area", "delay"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_techies_4"],
        tags: ["stun"],
        talentLevel: 25,
      },
    ],
    events: [
      {
        target: "hero",
        phase: "impact",
        tags: ["hit", "area", "slow", "delay"],
      },
      {
        target: "hero",
        phase: "impact",
        tags: ["hit", "slow", "stun", "area"],
        requires: ["talent:special_bonus_unique_techies_4"],
      },
    ],
  },
  tinker_deploy_turrets: {
    tags: ["ward", "push", "hit", "area", "uncontrolled"],
    wave: true,
    branches: [{ tags: ["interval", "range"], requires: ["scepter"] }],
  },
  tinker_warp_grenade: {
    tags: ["push", "hit", "slow", "weaken"],
    requires: ["shard"],
    note: "施加移速降低，已移除缠绕。",
  },
  undying_bite: {
    tags: ["strike", "onHit", "heal", "silence", "slow", "weaken", "dominate"],
    requires: ["shard"],
    note: "英雄与普通非远古单位的结算不同。",
  },
  undying_tombstone: {
    tags: ["summon", "slow", "zone"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_undying_3"],
        tags: ["summon", "trigger"],
        talentLevel: 25,
      },
    ],
  },
  venomancer_noxious_plague: {
    tags: ["dot", "percentage", "slow", "multiple", "undispellable"],
    wave: true,
    branches: [{ tags: ["cooldown", "magicLoss"], requires: ["scepter"] }],
    note: "伤害和减速不可驱散，传播效果可被驱散。",
  },
  venomancer_snakebite: {
    tags: ["dot", "punish"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_venomancer_5"],
        tags: ["undispellable"],
        talentLevel: 20,
      },
    ],
  },
  warlock_shadow_word: {
    tags: ["heal", "hit", "area", "either"],
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_warlock_7"],
        tags: ["haste", "slow"],
        talentLevel: 10,
      },
    ],
    events: [
      { target: "ally", phase: "hit", tags: ["heal", "area"] },
      { target: "hero", phase: "hit", tags: ["hit", "area"] },
    ],
  },
  weaver_time_lapse: {
    tags: ["rewind", "returnToOrigin", "dispel"],
    branches: [{ tags: ["cooldown"], requires: ["scepter"] }],
    note: "仅回溯自身，神杖另授予友军版本。",
  },
  weaver_time_lapse_ally: {
    tags: ["rewind", "returnToOrigin", "dispel", "friendly", "rescue"],
    requires: ["scepter"],
    note: "与自身时光倒流共用冷却。",
  },
};
