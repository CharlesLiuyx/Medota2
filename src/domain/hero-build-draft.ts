import {
  emptyInventory,
  updateInventory,
  type HeroInventory,
  type InventoryAction,
  type InventoryCatalog,
} from "./hero-inventory";
import {
  normalizeAbilityBuild,
  type HeroAbilityRule,
  type HeroAbilityBuildState,
} from "./hero-abilities";
import type { HeroTalent } from "./hero-build";

export interface BuildDraft {
  build: HeroAbilityBuildState;
  inventory: HeroInventory;
}

/** Recreate user choices through the pinned catalog. Never deserialize modifiers. */
export function restoreDraft(
  raw: string,
  key: string,
  catalog: InventoryCatalog,
  talents: readonly HeroTalent[],
  rules: readonly HeroAbilityRule[],
): BuildDraft | null {
  try {
    if (raw.length > 65536) return null;
    const saved = JSON.parse(raw) as BuildDraft & { key: string };
    const { build, inventory: s } = saved;
    if (
      saved.key !== key ||
      !Number.isInteger(build.level) ||
      !Array.isArray(build.selectedTalents) ||
      !build.abilityLevels ||
      !Array.isArray(s.slots) ||
      s.slots.length !== 6 ||
      !Array.isArray(s.statuses) ||
      s.statuses.length > catalog.statuses.length ||
      typeof s.curio !== "boolean"
    )
      return null;
    const normalized = normalizeAbilityBuild(build, talents, rules);
    if (JSON.stringify(normalized) !== JSON.stringify(build)) return null;
    let inventory = emptyInventory();
    function apply(action: InventoryAction) {
      inventory = updateInventory(inventory, action, catalog);
    }
    for (const [slot, value] of s.slots.entries()) {
      if (!value) continue;
      apply({ type: "equip", slot, item: value.item });
      if (value.choice) apply({ type: "choice", slot, choice: value.choice });
      const equipped = inventory.slots[slot];
      if (
        !equipped ||
        !Number.isInteger(value.charges) ||
        value.charges < 1 ||
        value.charges > equipped.charges
      )
        return null;
      equipped.charges = value.charges;
    }
    if (s.neutral) {
      apply({ type: "neutral-tier", tier: s.neutral.tier ?? s.neutralTier });
      apply({ type: "neutral-equip", target: "neutral", item: s.neutral.item });
      apply({ type: "neutral-choice", choice: s.neutral.choice });
    }
    apply({ type: "neutral-tier", tier: s.neutralTier });
    if (s.enchantment)
      apply({
        type: "neutral-equip",
        target: "enchantment",
        item: s.enchantment.item,
      });
    apply({ type: "curio", enabled: s.curio });
    apply({ type: "bauble-recrafts", count: s.baubleRecrafts });
    for (const id of s.statuses) {
      apply({ type: "status", id, enabled: true });
      apply({ type: "status-level", id, level: s.statusLevels?.[id] ?? 1 });
    }
    const canonical = (value: HeroInventory) =>
      JSON.stringify([
        value.slots,
        value.neutralTier,
        value.neutral,
        value.enchantment,
        value.curio,
        value.baubleRecrafts,
        value.statuses.map((id) => [id, value.statusLevels?.[id] ?? 1]),
      ]);
    return canonical(inventory) === canonical(s)
      ? { inventory, build: normalized }
      : null;
  } catch {
    return null;
  }
}
