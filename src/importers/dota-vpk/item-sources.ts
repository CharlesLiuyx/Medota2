import { parseKeyValues, uniqueObject } from "@/importers/keyvalues/parser";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import initial from "@/data/patch-notes/7.42.manifest.json";
import update from "@/data/patch-notes/7.42a.manifest.json";
import names from "@/data/entity-names/supplement.v1.json";
import { canonicalJsonSha256 } from "@/lib/hash";
import {
  nameSupplementProvenance,
  supplementEntityNames,
} from "@/domain/entity-names";

const exec = promisify(execFile);
export const itemExtras = [
  "scripts/npc/neutral_items.txt",
  "scripts/npc/npc_ability_ids.txt",
  "scripts/npc/npc_popular_items.txt",
] as const;

// Only a missing Git tree entry is optional. Read errors must not silently
// truncate the source set for the same revision.
export async function availableItemExtras(root: string, commit: string) {
  const { stdout } = await exec(
    "git",
    ["-C", root, "ls-tree", "-r", "--name-only", commit, "--", ...itemExtras],
    { timeout: 5000 },
  );
  const paths = new Set(stdout.split(/\r?\n/));
  return itemExtras.filter((path) => paths.has(path));
}

// These seven definitions are identical to the reviewed 6944 entries. Keep
// the original evidence and the descriptive markers scoped to item tokens.
const retained = new Set([
  "item_caster_rapier",
  "item_super_blink",
  "item_greater_mango",
  "item_mechanical_arm",
  "item_horizon",
  "item_bottomless_chalice",
  "item_miniboss_minion_summoner",
]);
const reviewed = names.entries.filter(
  (e) => e.entity === "item" && retained.has(e.key),
);
const laterNames: Record<string, string> = {
  item_stone_of_recall: "召回之石",
  item_berserkers_hood: "狂战士头巾",
  item_claszian_timepiece: "超维视界怀表",
  item_nothl_sigil: "虚无徽记",
};
const laterSource = {
  commit: update.source_commit,
  path: "resource/localization/abilities_schinese.txt",
  sha256: "d3162c2be3cee17589ba421448c297e50c10063fd0639e48ebb77954ef4fcf2f",
};
export function itemNames(commit: string) {
  if (commit !== initial.source_commit && commit !== update.source_commit)
    return {
      apply: (tokens: Record<string, string>, locale: "zh-CN" | "en") =>
        supplementEntityNames(tokens, commit, locale),
      provenance: nameSupplementProvenance(commit),
    };
  const extra = commit === initial.source_commit ? laterNames : {};
  return {
    apply(tokens: Record<string, string>, locale: "zh-CN" | "en") {
      const result = { ...tokens };
      const en = locale === "en";
      for (const entry of reviewed) {
        const key = "dota_tooltip_ability_" + entry.key;
        if (!result[key])
          result[key] =
            (en ? entry.names.en : entry.names.zh) +
            (entry.kind === "descriptive"
              ? en
                ? " (descriptive)"
                : "（用途名）"
              : "");
      }
      if (!en)
        for (const [key, name] of Object.entries(extra))
          result["dota_tooltip_ability_" + key] ||= name;
      return result;
    },
    provenance: {
      id: "item-names-742-v1",
      content_sha256: canonicalJsonSha256({ reviewed, extra }),
      base: names.contentSha256,
      ...(commit === initial.source_commit
        ? { additional_source: laterSource }
        : {}),
    },
  };
}
export function itemIdentifiers(text: string) {
  const result = new Map<string, number>();
  if (!text) return result;
  const root = uniqueObject(parseKeyValues(text), "DOTAAbilityIDs");
  const ids = uniqueObject(uniqueObject(root, "ItemAbilities"), "Locked");
  const seen = new Set<number>();
  for (const { key, value } of ids.entries) {
    if (!key.startsWith("item_")) continue;
    const id = Number(value);
    if (
      typeof value !== "string" ||
      !/^\d+$/.test(value) ||
      !Number.isSafeInteger(id) ||
      seen.has(id) ||
      result.has(key)
    )
      throw new Error("Invalid or duplicate item ID: " + key);
    result.set(key, id);
    seen.add(id);
  }
  return result;
}
