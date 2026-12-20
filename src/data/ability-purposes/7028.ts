import type { PurposeChanges } from "./definitions";

export const changes7028: PurposeChanges = {
  bex_cosmic_horrors: {
    tags: ["summon", "root", "hit", "area", "madness", "auto", "uncontrolled"],
    buildings: ["units"],
    branches: [
      {
        tags: ["extend", "quantity", "summon", "trigger"],
        requires: ["shard"],
      },
    ],
    events: [
      {
        target: "hero",
        phase: "hit",
        tags: ["root", "hit", "area", "madness"],
      },
      {
        target: "unit",
        phase: "activation",
        tags: ["summon", "auto", "uncontrolled"],
      },
      {
        target: "structure",
        phase: "attack",
        tags: ["summon"],
        buildings: ["units"],
      },
    ],
    note: "命中敌人后生成魔物。建筑为最低优先级，魔物对建筑造成 25% 伤害。",
    strength: {
      root: {
        field: "root_duration",
        hit: "初次冲击命中",
        values: [1, 1.5, 2, 2.5],
      },
      damage: {
        field: "impact_damage",
        hit: "初次冲击命中",
        values: [50, 75, 100, 125],
      },
    },
  },
  bex_eldritch_grasp: {
    tags: [
      "pull",
      "slow",
      "reveal",
      "dot",
      "hit",
      "area",
      "madness",
      "delay",
      "escapable",
    ],
    buildings: ["anchor"],
    events: [
      {
        target: "structure",
        phase: "activation",
        tags: [],
        buildings: ["anchor"],
      },
      {
        target: "hero",
        phase: "channel",
        tags: ["slow", "reveal", "dot", "area", "madness"],
      },
      {
        target: "hero",
        phase: "impact",
        tags: ["pull", "hit", "delay", "madness", "area"],
      },
    ],
    note: "建筑只作施法中心。未挣脱的敌人会被拉回，碰撞的眩晕时长为零。",
  },
  bex_engorge: {
    tags: ["banish", "push", "hit", "area", "madness", "linked"],
    needs: "bex_howling_mass",
    wave: true,
    branches: [
      {
        requires: ["talent:special_bonus_unique_bex_engorge_shield_per_hero"],
        tags: ["barrier"],
        talentLevel: 20,
      },
    ],
    events: [
      { target: "hero", phase: "activation", tags: ["banish", "area"] },
      {
        target: "hero",
        phase: "impact",
        tags: ["push", "hit", "area", "madness"],
      },
    ],
    note: "仅在神嚎之沌期间可用。吞入和吐出分阶段结算。",
  },
  bex_howling_mass: {
    tags: ["transform", "barrier", "terrain", "resistance", "dot", "madness"],
    branches: [{ tags: ["summon", "trigger"], requires: ["shard"] }],
    events: [
      {
        target: "self",
        phase: "activation",
        tags: ["transform", "barrier", "terrain", "resistance"],
      },
      { target: "hero", phase: "channel", tags: ["dot", "madness"] },
    ],
  },
  bex_madness: {
    tags: ["force", "hit", "madness", "trigger"],
    branches: [
      {
        requires: [
          "talent:special_bonus_unique_bex_madness_magic_resist_debuff_per_stack",
        ],
        tags: ["magicLoss"],
        talentLevel: 20,
      },
    ],
    events: [
      {
        target: "hero",
        phase: "activation",
        tags: ["force", "hit", "trigger", "madness"],
      },
    ],
  },
  bex_shriek: {
    tags: ["dot", "area", "channel", "madness", "cost"],
    wave: true,
    events: [
      {
        target: "hero",
        phase: "channel",
        tags: ["dot", "area", "channel", "madness"],
      },
    ],
    note: "变身时改为周身范围。缴械作用于施法者。",
  },
  bex_shriek_stop: { parent: "bex_shriek" },
  bex_tendril: {
    tags: ["summon", "hit", "slow", "madness", "auto", "uncontrolled"],
    requires: ["scepter"],
    events: [
      {
        target: "unit",
        phase: "activation",
        tags: ["summon", "auto", "uncontrolled"],
      },
      { target: "hero", phase: "attack", tags: ["hit", "slow", "madness"] },
    ],
  },
  lycan_pack_hunter: {
    tags: ["onHit", "lifesteal", "reveal", "cooperate", "trigger"],
    note: "仅 1200 范围内可新增标记，范围外可利用已有标记。",
  },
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
        cooldown: [17, 16, 15, 14],
        mana: [105, 105, 105, 105],
      },
      damage: {
        field: "impact_damage",
        hit: "落点范围内的一名敌人",
        values: [60, 130, 200, 270],
      },
    },
  },
  special_bonus_hp_regen_4: null,
  special_bonus_hp_regen_4_5: { modifies: ["regen"] },
  special_bonus_unique_bex_cosmic_horrors_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_bex_cosmic_horrors_health: { modifies: ["toughness"] },
  special_bonus_unique_bex_eldritch_grasp_radius: { modifies: ["widen"] },
  special_bonus_unique_bex_engorge_shield_per_hero: { modifies: ["barrier"] },
  special_bonus_unique_bex_horror_haste: { modifies: ["haste", "attackSpeed"] },
  special_bonus_unique_bex_howling_mass_cooldown: { modifies: ["cooldown"] },
  special_bonus_unique_bex_madness_debuff_duration: { modifies: ["extend"] },
  special_bonus_unique_bex_madness_magic_resist_debuff_per_stack: {
    modifies: ["magicLoss"],
  },
};
