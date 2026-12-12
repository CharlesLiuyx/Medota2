import type { KeyValuesObject } from "@/importers/keyvalues/parser";

export interface NeutralTierPool {
  tier: number;
  items: Map<string, number>;
  enchantments: Map<string, number>;
}
const child = (root: KeyValuesObject | undefined, key: string) => {
  const matches = root?.entries.filter((e) => e.key === key);
  if (!matches?.length) return undefined;
  const entry = matches[0].value;
  if (matches.length !== 1 || typeof entry !== "object")
    throw new Error(`Invalid neutral pool block: ${key}`);
  return entry;
};
/** Tier membership and enhancement level are independent source facts. */
export function neutralPool(
  raw: KeyValuesObject | null | undefined,
  primary: string,
): NeutralTierPool[] {
  const tiers = child(
    child(raw ?? undefined, "neutral_items"),
    "neutral_tiers",
  );
  if (!raw) return [];
  if (!tiers?.entries.length) throw new Error("Missing neutral tiers");
  const entries = (root: KeyValuesObject | undefined) => {
    const result = new Map<string, number>();
    for (const entry of root?.entries ?? []) {
      if (
        typeof entry.value !== "string" ||
        !/^[1-9]\d*$/.test(entry.value) ||
        !Number.isSafeInteger(Number(entry.value))
      )
        throw new Error(`Invalid neutral pool entry: ${entry.key}`);
      if (result.has(entry.key))
        throw new Error(`Duplicate neutral item: ${entry.key}`);
      result.set(entry.key, Number(entry.value));
    }
    return result;
  };
  const seen = new Set<number>();
  return tiers.entries
    .map((entry) => {
      const tier = Number(entry.key);
      if (
        tier < 1 ||
        !Number.isSafeInteger(tier) ||
        typeof entry.value !== "object" ||
        seen.has(tier)
      )
        throw new Error(`Invalid neutral tier: ${entry.key}`);
      seen.add(tier);
      // 7.42 splits each tier into draw pools. Keep the full selection, not
      // just the number of options randomly offered during a match.
      const direct = child(entry.value, "items");
      const pools = child(entry.value, "item_pools");
      if (direct && pools) throw new Error(`Ambiguous neutral tier: ${tier}`);
      const items = entries(direct);
      const names = new Set<string>();
      for (const pool of pools?.entries ?? []) {
        if (typeof pool.value === "string" || names.has(pool.key))
          throw new Error(`Invalid neutral pool: ${pool.key}`);
        names.add(pool.key);
        const members = entries(child(pool.value, "items"));
        if (!members.size) throw new Error(`Empty neutral pool: ${pool.key}`);
        for (const [id, level] of members) {
          if (items.has(id)) throw new Error(`Duplicate neutral item: ${id}`);
          items.set(id, level);
        }
      }
      if (!direct && !pools)
        throw new Error(`Unknown neutral item layout: ${tier}`);
      if (pools && !items.size) throw new Error(`Empty neutral tier: ${tier}`);
      const enhancements = child(entry.value, "enhancements");
      const enchantments = entries(child(enhancements, "global"));
      for (const [id, level] of entries(child(enhancements, primary))) {
        if (enchantments.has(id) && enchantments.get(id) !== level)
          throw new Error(`Conflicting enhancement level: ${id}`);
        enchantments.set(id, level);
      }
      return {
        tier,
        items,
        enchantments,
      };
    })
    .sort((a, b) => a.tier - b.tier);
}
