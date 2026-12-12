import type { readPinnedItemSnapshot } from "./item-snapshot";
import { adaptInventory } from "./inventory-adapter";
import { neutralPool } from "./neutral-pool";

type Snapshot = NonNullable<Awaited<ReturnType<typeof readPinnedItemSnapshot>>>;

// Inventory and art are independent of the hero import gate. Report every
// unresolved identity, including definitions outside the current shop.
export function itemCoverage(
  snapshot: Snapshot,
  source: {
    sourceCommit: string;
    sourceRepository: string;
    clientVersion: string;
  },
) {
  const { items, itemIds, neutralRaw, popularRaw } = snapshot;
  const definitions = new Set(items.map((i) => i.internalName));
  const keys = (test: (item: (typeof items)[number]) => boolean) =>
    items.filter(test).map((i) => i.internalName);
  const inventory = adaptInventory(snapshot, {
    commit: source.sourceCommit,
    repository: source.sourceRepository,
    clientVersion: source.clientVersion,
    path: "scripts/npc/items.txt",
  });
  const tiers = neutralPool(neutralRaw, "strength");
  for (const primary of ["agility", "intelligence", "universal"]) {
    for (const tier of neutralPool(neutralRaw, primary))
      for (const key of tier.enchantments.keys())
        if (!definitions.has(key))
          throw new Error("Unknown neutral enchantment: " + key);
  }
  const references = new Set(
    items.flatMap((i) => [
      ...(i.result ? [i.result] : []),
      ...i.requirements.flat().map((k) => k.replace(/\*+$/u, "")),
    ]),
  );
  return {
    definitions: items.length,
    ids: itemIds.size,
    notes: [...snapshot.details.values()].reduce(
      (count, d) => count + d.notes.length,
      0,
    ),
    lore: [...snapshot.details.values()].filter((d) => d.lore.zh || d.lore.en)
      .length,
    popularItemsAvailable: !!popularRaw,
    inventoryEnabled: inventory.supported,
    equipment: inventory.items.length,
    neutralTiers: tiers.map((t) => ({ tier: t.tier, items: t.items.size })),
    missing: {
      neutralPool: !tiers.length,
      ids: keys((i) => !itemIds.has(i.internalName)),
      zh: keys((i) => i.nameLocales?.zh !== "zh-CN"),
      en: keys((i) => i.nameLocales?.en !== "en"),
      parameters: items.flatMap((i) =>
        i.stats
          .filter((s) => s.zh === "未命名参数" || s.en === "Unnamed parameter")
          .map((s) => i.internalName + "." + s.key),
      ),
      recipes: [...references].filter((k) => !definitions.has(k)),
      unresolvedDescriptions: keys(
        (i) =>
          i.descriptions.zh.includes("数值待补充") ||
          i.descriptions.en.includes("value unavailable"),
      ),
    },
  };
}
