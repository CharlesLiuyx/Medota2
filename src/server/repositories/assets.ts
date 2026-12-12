import { peerPreview } from "@/config/peer-preview";
import { blobPath, verifiedFile } from "@/development/data-sync/files";
import sharp from "sharp";
import "server-only";
import { visibleCatalogs } from "@/server/catalog-visibility";

import { getWebDatabase } from "@/server/db/client";
import { assertSchemaCurrent } from "@/server/db/migrations";
import type { VerifiedDatabase } from "@/server/environment/contract";

export type AssetEntityType = "hero" | "ability" | "unit" | "item";

export interface ActiveAssetVariant {
  content: Buffer;
  contentSha256: string;
  mimeType: string;
  width: number;
  height: number;
  byteSize: number;
  lodKey: string;
  targetWidth: number | null;
  sourceType: string;
  logicalPath: string;
}

interface ActiveAssetVariantRow {
  content: Buffer;
  content_sha256: string;
  mime_type: string;
  width: number;
  height: number;
  byte_size: string;
  lod_key: string;
  target_width: number | null;
  source_type: string;
  logical_path: string;
}

let schemaPromise: Promise<string> | undefined;

async function ensureReady(): Promise<VerifiedDatabase> {
  const database = await getWebDatabase();
  schemaPromise ??= assertSchemaCurrent(database);
  await schemaPromise;
  return database;
}

export async function getActiveEntityIcon(
  entityType: AssetEntityType,
  entityKey: string,
  requestedWidth: number | null,
  assetDatasetVersionId?: string,
): Promise<ActiveAssetVariant | null> {
  const database = await ensureReady();
  const independent = entityType === "unit" || entityType === "item";
  const prefix = entityType === "item" ? "item" : "unit";
  const result = await database.query<ActiveAssetVariantRow>(
    `${assetDatasetVersionId ? "" : visibleCatalogs(database.identity.environment)} SELECT b.content, b.content_sha256, b.mime_type, b.width, b.height,
       b.byte_size::text, v.lod_key, v.target_width, o.source_type, o.logical_path
     FROM ${independent ? `${prefix}_asset_bindings` : "entity_asset_bindings"} binding
     JOIN asset_objects o ON o.id = binding.asset_object_id
     JOIN asset_variants v ON v.asset_object_id = o.id
     JOIN asset_blobs b ON b.content_sha256 = v.blob_sha256
     WHERE ${independent ? `$1::text = '${prefix}' AND binding.${prefix}_key = $2` : "binding.entity_type = $1 AND binding.entity_key = $2 AND binding.asset_kind = 'icon'"}
       AND ${
         assetDatasetVersionId
           ? `binding.${independent ? "dataset_version_id" : "asset_dataset_version_id"} = $4::uuid`
           : `binding.${independent ? "dataset_version_id" : "asset_dataset_version_id"} = (
               SELECT asset_head.${independent ? "dataset_version_id" : "asset_dataset_version_id"}
               FROM visible_catalogs catalog_head
               JOIN ${independent ? `${prefix}_asset_heads` : "asset_dataset_heads"} asset_head
                 ON asset_head.catalog_dataset_version_id = catalog_head.id
               WHERE catalog_head.is_current
             )`
       }
     ORDER BY
       CASE
         WHEN $3::integer IS NULL THEN CASE WHEN v.lod_key = 'original' THEN 0 ELSE 1 END
         WHEN v.lod_key <> 'original' AND b.width >= $3::integer THEN 0
         ELSE 1
       END,
       CASE
         WHEN $3::integer IS NOT NULL
           AND v.lod_key <> 'original'
           AND b.width >= $3::integer
         THEN b.width
       END ASC NULLS LAST,
       CASE WHEN $3::integer IS NOT NULL THEN b.width END DESC NULLS LAST,
       CASE
         WHEN $3::integer IS NOT NULL AND v.lod_key = 'original' THEN 1
         ELSE 0
       END,
       CASE WHEN v.lod_key <> 'original' THEN v.target_width END ASC NULLS LAST,
       v.lod_key
     LIMIT 1`,
    assetDatasetVersionId
      ? [entityType, entityKey, requestedWidth, assetDatasetVersionId]
      : [entityType, entityKey, requestedWidth],
  );
  const row = result.rows[0];
  if (!row && entityType === "item" && assetDatasetVersionId) {
    const view = await peerPreview();
    const target =
      requestedWidth && [64, 128, 256].find((w) => w >= requestedWidth);
    const lodKey = target ? "w" + target : "original";
    const file = view?.icons[assetDatasetVersionId]?.find(
      (f) => f.path === entityKey + "/" + lodKey,
    );
    if (view && file) {
      const content = await verifiedFile(
        blobPath(view.root, file.sha256),
        file,
      );
      const { width, height, format } = await sharp(content).metadata();
      return {
        content,
        contentSha256: file.sha256,
        mimeType: "image/" + format,
        width,
        height,
        byteSize: file.bytes,
        lodKey,
        targetWidth: target ?? null,
        sourceType: "peer-preview",
        logicalPath: file.path,
      };
    }
  }
  if (!row) return null;
  return {
    content: row.content,
    contentSha256: row.content_sha256,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    byteSize: Number(row.byte_size),
    lodKey: row.lod_key,
    targetWidth: row.target_width,
    sourceType: row.source_type,
    logicalPath: row.logical_path,
  };
}
