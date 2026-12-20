import type { PurposeChanges } from "./definitions";

export const changes6944: PurposeChanges = {
  abyssal_underlord_pit_of_malice: {
    tags: ["root", "hit", "area", "zone"],
    branches: [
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
  bounty_hunter_track: {
    tags: ["trueSight", "information", "amplify", "gold", "trigger"],
    branches: [
      {
        requires: ["talent:special_bonus_unique_bounty_hunter_8"],
        tags: ["vision"],
        talentLevel: 25,
      },
    ],
  },
  invoker_ghost_walk: {
    tags: ["invisible", "regen", "mana", "slow"],
    needs: "invoker_invoke",
    branches: [
      { tags: ["dot", "linked", "area"], requires: ["shard"], target: "hero" },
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
        values: [60, 140, 220, 300],
      },
    },
  },
  special_bonus_unique_earth_spirit_8: { modifies: ["dot"] },
  special_bonus_unique_treant_8: { modifies: ["extend"] },
};
