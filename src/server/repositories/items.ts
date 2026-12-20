import { peerPreview } from "@/config/peer-preview";
import "server-only";
import { publishesOnImport } from "@/domain/environment";
import { sourceFileRecord } from "@/server/services/source-file-records";
import { getWebDatabase } from "@/server/db/client";
import { getCatalogMeta } from "./heroes";
import {
  readPinnedItemSnapshot,
  type ItemSnapshotMeta,
} from "@/importers/dota-vpk/item-snapshot";
export async function readItemSnapshot(meta: ItemSnapshotMeta) {
  const record = await sourceFileRecord(meta.datasetVersionId, "steam.inf");
  return readPinnedItemSnapshot(meta, record ?? undefined);
}
export async function getItemOverview(
  datasetVersionId?: string,
  preview = true,
) {
  const meta = await getCatalogMeta(datasetVersionId);
  const db = meta ? await getWebDatabase() : null;
  const [head, snapshot] = await Promise.all([
    db && meta
      ? db.query<{ version: string; missing: string[] | null }>(
          `SELECT v.id AS version, v.provenance->'images'->'missing' AS missing FROM item_asset_dataset_versions v
           LEFT JOIN item_asset_heads h ON h.dataset_version_id=v.id
           WHERE v.catalog_dataset_version_id=$1 AND
             (h.dataset_version_id IS NOT NULL OR ($2 AND v.provenance->'images' ? 'missing'))
           ORDER BY (h.dataset_version_id IS NOT NULL) DESC,
             jsonb_array_length(v.provenance->'images'->'missing') ASC, v.imported_at DESC, v.id LIMIT 1`,
          [meta.datasetVersionId, publishesOnImport(db.identity.environment)],
        )
      : null,
    meta ? readItemSnapshot(meta) : null,
  ]);
  const imageVersion = head?.rows[0]?.version ?? null;
  const icons =
    imageVersion && preview ? (await peerPreview())?.icons[imageVersion] : null;
  const missing = head?.rows[0]?.missing ?? [];
  return {
    meta,
    snapshot,
    imageVersion,
    previewIconSources: new Map(
      missing.flatMap((key) => {
        const source = icons?.find(
          (f) => f.path === key + "/original",
        )?.localArtwork;
        return source ? [[key, source] as const] : [];
      }),
    ),
    missingIcons: missing.filter(
      (k) => !icons?.some((f) => f.path === k + "/original"),
    ),
  };
}
