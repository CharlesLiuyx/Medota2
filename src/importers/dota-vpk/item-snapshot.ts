import { parseKeyValues } from "@/importers/keyvalues/parser";
import { ResourceCache } from "@/lib/resource-cache";
import { pinnedVpkRoots } from "./source-roots";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { loadLocalEnv } from "@/config/env";
import { adaptItems, ITEM_ADAPTER_VERSION } from "./item-adapter";
import { unitTokens } from "./unit-adapter";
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
const exec = promisify(execFile);
const cache = new ResourceCache<
  | (ReturnType<typeof adaptItems> & {
      provenance: object;
      itemIds: Map<string, number>;
      popularRaw: ReturnType<typeof parseKeyValues> | null;
      neutralRaw: ReturnType<typeof parseKeyValues> | null;
    })
  | null
>({ entries: 2, bytes: 48 * 1024 * 1024 });
const paths = [
  "scripts/npc/items.txt",
  "resource/localization/abilities_schinese.txt",
  "resource/localization/abilities_english.txt",
  ...itemExtras,
];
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
        const read = async (path: string) =>
          (
            await exec(
              "git",
              ["-C", root, "show", `${meta.sourceCommit}:${path}`],
              { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout: 5000 },
            )
          ).stdout;
        if (sha(await read("steam.inf")) !== record.raw_sha256) continue;
        const available = new Set<string>(
          await availableItemExtras(root, meta.sourceCommit),
        );
        files = await Promise.all(
          paths.map((path, i) =>
            i < 3 || available.has(path) ? read(path) : "",
          ),
        );
      } catch {
        continue;
      }
      // Validation failures propagate: never silently accept a malformed snapshot.
      const names = itemNames(meta.sourceCommit);
      const adapted = adaptItems(
        files[0],
        names.apply(unitTokens(files[1]), "zh-CN"),
        names.apply(unitTokens(files[2]), "en"),
        meta.sourceCommit,
      );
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
