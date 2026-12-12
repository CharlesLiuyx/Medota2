import initial from "@/data/patch-notes/7.42.manifest.json";
import update from "@/data/patch-notes/7.42a.manifest.json";

// A rule is selected by an exact source identity, never a patch name prefix.
// Base health comes from the resolved hero (including individual overrides).
const previous = new Set([
  "991daaf6fc24b08445209d9ce8767e145bab107e",
  "f4c45719314754567cb4ef4fe343bbc790a311f4",
]);
const base = {
  healthPerStrength: 22,
  regenPerStrength: 0.1,
  armorPerAgility: 0.16,
  attackSpeedPerAgility: 1,
  manaPerIntelligence: 12,
  regenPerIntelligence: 0.05,
  resistancePerIntelligence: 0.1,
} as const;
const current = {
  ...base,
  healthPerStrength: 20,
  resistancePerIntelligence: 0.125,
} as const;

const currentSources = new Set([initial.source_commit, update.source_commit]);

export function attributeRules(commit: string | null) {
  if (commit && currentSources.has(commit)) return current;
  return commit && previous.has(commit) ? base : null;
}

// Updating base stats does not validate active buffs or equipment stacking.
export const supportsHeroModifiers = (commit: string | null) =>
  previous.has(commit ?? "");
export const hasItemPotency = (commit: string) => currentSources.has(commit);

// Item fields and consumption rules are reviewed independently of hero
// passives, talents and provider modifiers.
export function supportsInventory(commit: string) {
  return previous.has(commit) || currentSources.has(commit);
}
