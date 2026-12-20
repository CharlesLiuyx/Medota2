import {
  unitSnapshots as cache,
  cachedUnitTokens,
  dictionaryPaths,
  snapshotReader,
} from "./source-cache";
import { pinnedVpkRoots } from "./source-roots";
import { createHash } from "node:crypto";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { loadLocalEnv } from "@/config/env";
import { adaptUnits, UNIT_ADAPTER_VERSION } from "./unit-adapter";
import {
  nameSupplementProvenance,
  supplementEntityNames,
} from "@/domain/entity-names";
export interface UnitSnapshotMeta {
  datasetVersionId: string;
  sourceCommit: string;
  sourceRepository: string;
  clientVersion: string;
}
const paths = ["scripts/npc/npc_units.txt", ...dictionaryPaths];
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
export async function readPinnedUnitSnapshot(
  meta: UnitSnapshotMeta,
  record: { source_commit: string; raw_sha256: string } | undefined,
) {
  loadLocalEnv();
  if (!/^[a-f0-9]{40}$/.test(meta.sourceCommit)) return null;
  if (!record || record.source_commit !== meta.sourceCommit) return null;
  const roots = pinnedVpkRoots(meta.sourceCommit);
  const key = JSON.stringify([
    meta,
    record.raw_sha256,
    UNIT_ADAPTER_VERSION,
    roots,
  ]);
  const snapshot = await cache.get(key, async () => {
    for (const root of roots) {
      let files: string[];
      try {
        const read = await snapshotReader(
          root,
          meta.sourceCommit,
          record.raw_sha256,
        );
        if (!read) continue;
        files = await Promise.all(paths.map(read));
      } catch {
        continue;
      }
      // Validation failures propagate: never silently accept a malformed snapshot.
      // A cold unit read can parse two multi-megabyte dictionaries. Service
      // waiting requests before adapting the next language and the units.
      await yieldToRequests();
      const chinese = supplementEntityNames(
        cachedUnitTokens(files[1]),
        meta.sourceCommit,
        "zh-CN",
      );
      await yieldToRequests();
      const english = supplementEntityNames(
        cachedUnitTokens(files[2]),
        meta.sourceCommit,
        "en",
      );
      await yieldToRequests();
      const adapted = adaptUnits(files[0], chinese, english);
      const snapshot = {
        ...adapted,
        provenance: {
          source_repository: meta.sourceRepository,
          source_commit: meta.sourceCommit,
          source_path: paths[0],
          client_version: meta.clientVersion,
          imported_at: new Date().toISOString(),
          importer_version: UNIT_ADAPTER_VERSION,
          schema_version: "unit-read-model-v1",
          name_supplement: nameSupplementProvenance(meta.sourceCommit),
          files: paths.map((path, i) => ({
            source_path: path,
            raw_sha256: sha(files[i]),
          })),
        },
      };
      return snapshot;
    }
    return null;
  });
  if (!snapshot) cache.delete(key);
  return snapshot;
}
