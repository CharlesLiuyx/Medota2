import { parseKeyValues } from "@/importers/keyvalues/parser";
import {
  itemSnapshots as cache,
  cachedUnitTokens,
  dictionaryPaths,
  snapshotReader,
} from "./source-cache";
import { pinnedVpkRoots } from "./source-roots";
import { createHash } from "node:crypto";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { loadLocalEnv } from "@/config/env";
import { adaptItems, ITEM_ADAPTER_VERSION } from "./item-adapter";
import { itemParameterProvenance } from "@/domain/item-parameter-labels";
import {
  availableItemExtras,
  itemExtras,
  itemNames,
  itemIdentifiers,
} from "./item-sources";
export interface ItemSnapshotMeta {
  datasetVersionId: string;
  sourceCommit: string;
  sourceRepository: string;
  clientVersion: string;
}
const required = ["scripts/npc/items.txt", ...dictionaryPaths];
const paths = [...required, ...itemExtras];
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
export async function readPinnedItemSnapshot(
  meta: ItemSnapshotMeta,
  record: { source_commit: string; raw_sha256: string } | undefined,
) {
  loadLocalEnv();
  if (!/^[a-f0-9]{40}$/.test(meta.sourceCommit)) return null;
  if (!record || record.source_commit !== meta.sourceCommit) return null;
  const roots = pinnedVpkRoots(meta.sourceCommit);
  const key = JSON.stringify([
    meta,
    record.raw_sha256,
    ITEM_ADAPTER_VERSION,
    "neutral-pool-v2",
    roots,
  ]);
  const snapshot = await cache.get(key, async () => {
    for (const root of roots) {
      let files: string[];
      try {
        // Only list names while validating steam.inf. Never read definitions
        // or reuse dictionaries before this root passes the identity check.
        const [read, available] = await Promise.all([
          snapshotReader(root, meta.sourceCommit, record.raw_sha256),
          availableItemExtras(root, meta.sourceCommit),
        ]);
        if (!read) continue;
        // A present but unreadable optional file rejects this source.
        files = await Promise.all([
          ...required.map(read),
          ...itemExtras.map((path) =>
            available.includes(path) ? read(path) : "",
          ),
        ]);
      } catch {
        continue;
      }
      // Validation failures propagate: never silently accept a malformed snapshot.
      // Let queued page assets and navigation requests run between the two
      // dictionaries and the item projection on a cold read.
      await yieldToRequests();
      const names = itemNames(meta.sourceCommit);
      const chinese = names.apply(cachedUnitTokens(files[1]), "zh-CN");
      await yieldToRequests();
      const english = names.apply(cachedUnitTokens(files[2]), "en");
      await yieldToRequests();
      const adapted = adaptItems(files[0], chinese, english, meta.sourceCommit);
      const snapshot = {
        ...adapted,
        itemIds: itemIdentifiers(files[4]),
        popularRaw: files[5] ? parseKeyValues(files[5]) : null,
        neutralRaw: files[3] ? parseKeyValues(files[3]) : null,
        provenance: {
          source_repository: meta.sourceRepository,
          source_commit: meta.sourceCommit,
          source_path: paths[0],
          client_version: meta.clientVersion,
          imported_at: new Date().toISOString(),
          importer_version: ITEM_ADAPTER_VERSION,
          schema_version: "item-read-model-v2",
          name_supplement: names.provenance,
          missing_files: paths.filter((_, i) => !files[i]),
          parameter_labels: itemParameterProvenance(meta.sourceCommit),
          files: paths.flatMap((path, i) =>
            files[i]
              ? [
                  {
                    source_path: path,
                    raw_sha256: sha(files[i]),
                  },
                ]
              : [],
          ),
        },
      };
      return snapshot;
    }
    return null;
  });
  if (!snapshot) cache.delete(key);
  return snapshot;
}
