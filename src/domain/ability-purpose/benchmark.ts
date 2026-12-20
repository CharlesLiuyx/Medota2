/** Reproducible inputs, independent of the user's equipment, filters and sort.
 * Change the calculation revision and recheck registered releases on any edit. */
export const B = {
  heroLevel: 15,
  attack: 200,
  attackTime: 1,
  str: 100,
  agi: 100,
  int: 100,
  speed: 350,
  maxHp: 2000,
  hp: 1000,
  missingHp: 1000,
  maxMana: 1500,
  mana: 750,
  enemyAttack: 150,
  enemyInt: 75,
  targetMaxHp: 2000,
  targetHp: 1000,
  // Final defenses of the reference enemy, independent of the caster.
  targetArmor: 15,
  targetMagicResistance: 25,
  targetMissingHp: 1000,
  targetMaxMana: 1000,
  targetMana: 500,
  targetMissingMana: 500,
  spell: 300,
  castMana: 100,
  travel: 600,
  hits: 3,
  units: 3,
  cooling: 2,
  window: 5,
  tick: 0.5,
  deathPeriod: 60,
  control: 2,
  miniStun: 0.1,
  baseSpeed: 300,
  projectile: 1000,
  armor: 15,
  manaRegen: 5,
  regen: 10,
  procChance: 20,
  emergencyHp: 400,
  orbs: 3,
  attributes: 3,
  radius: 300,
  vision: 1800,
  creepHp: 500,
  bountyXp: 100,
  kills: 3,
  deathGold: 200,
  farmTime: 600,
  bountyGold: 100,
  copiedAbilities: 3,
} as const;

export type ScenarioVersion = "7.41" | "7.42" | "7.42a";
export type CalculationBasis = "standard" | "fixed";
export type ScenarioInfo = {
  /** Translatable review rationale and the evaluated expression. */
  note?: string;
  formula?: string;
  /** Growth inputs expressed separately from the resulting effect. */
  progression?: string[];
  unlock?: "scepter" | "shard";
};
