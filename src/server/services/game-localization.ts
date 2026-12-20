import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import "server-only";
import { cache as requestCache } from "react";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadLocalEnv } from "@/config/env";
import { cachedUnitTokens } from "@/importers/dota-vpk/source-cache";
import { supplementEntityNames } from "@/domain/entity-names";
import { sourceFileRecord } from "./source-file-records";

// The supplemental tooltip labels must belong to the SAME immutable snapshot.
// Never read an unverified neighbouring checkout or fetch a newer game version.
export const getGameLocalization = requestCache(
  async function getGameLocalization(
    dataset: string,
    commit: string | null,
    locale: string,
  ): Promise<Record<string, string>> {
    loadLocalEnv();
    const path = `resource/localization/abilities_${locale === "en" ? "english" : "schinese"}.txt`;
    const record = await sourceFileRecord(dataset, path);
    const hash = record?.raw_sha256;
    const sourceCommit = record?.source_commit;
    if (
      !hash ||
      !sourceCommit ||
      !/^[a-f0-9]{40}$/u.test(sourceCommit ?? "") ||
      (commit && commit !== sourceCommit)
    )
      return {};
    const roots = pinnedVpkRoots(sourceCommit);
    for (const root of roots) {
      try {
        const data = await readFile(resolve(root, path));
        if (createHash("sha256").update(data).digest("hex") !== hash) continue;
        // Names depend on the reviewed commit even if two versions share a file.
        // Reuse the completed dictionary only after checking the actual bytes.
        const key = `${sourceCommit}:${locale}:${hash}`;
        const existing = cache.get(key);
        if (existing) return existing;
        const index = supplementEntityNames(
          cachedUnitTokens(data.toString("utf8")),
          sourceCommit,
          locale,
        );
        if (cache.size >= 4) cache.delete(cache.keys().next().value!);
        cache.set(key, index);
        return index;
      } catch {
        /* Missing optional source: use stored descriptions and known labels. */
      }
    }
    return supplementEntityNames({}, sourceCommit, locale);
  },
);
const cache = new Map<string, Record<string, string>>();

export async function warmGameLocalization(
  dataset: string,
  commit: string,
  locale: string,
) {
  // This hint only skips speculative work. Every real read checks the pinned
  // file and database record before using a completed dictionary.
  const prefix = `${commit}:${locale}:`;
  if ([...cache.keys()].some((key) => key.startsWith(prefix))) return;
  try {
    await getGameLocalization(dataset, commit, locale);
  } catch {
    // A navigation will retry with its own current identity.
  }
}

// A card reads value labels, their $variable references and numbered notes.
// Keep the full, verified dictionary on the server. Notes can have gaps and
// their source order matters. Index them once per immutable dictionary.
const notes = new WeakMap<Record<string, string>, Map<string, string[]>>();
export function abilityTooltipTokens(
  tokens: Record<string, string>,
  abilities: readonly {
    internal_name: string;
    values: readonly { value_key: string }[];
  }[],
) {
  let noteIndex = notes.get(tokens);
  if (!noteIndex) {
    noteIndex = new Map();
    for (const key of Object.keys(tokens)) {
      const match = /^(dota_tooltip_ability_.+)_note\d+$/u.exec(key);
      if (!match) continue;
      const keys = noteIndex.get(match[1]) ?? [];
      keys.push(key);
      noteIndex.set(match[1], keys);
    }
    notes.set(tokens, noteIndex);
  }
  const result: Record<string, string> = {};
  for (const ability of abilities) {
    const prefix = `dota_tooltip_ability_${ability.internal_name.toLowerCase()}`;
    for (const key of noteIndex.get(prefix) ?? []) result[key] = tokens[key];
    for (const row of ability.values) {
      const key = `${prefix}_${row.value_key.toLowerCase()}`;
      const value = tokens[key];
      if (value === undefined) continue;
      result[key] = value;
      for (const match of value.matchAll(/\$([a-zA-Z_][a-zA-Z0-9_]*)/gu)) {
        const variable = `dota_ability_variable_${match[1].toLowerCase()}`;
        if (Object.hasOwn(tokens, variable))
          result[variable] = tokens[variable];
      }
    }
  }
  return result;
}
