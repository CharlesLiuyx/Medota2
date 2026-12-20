import { readPinnedUnitSnapshot } from "@/importers/dota-vpk/unit-snapshot";
import { readPinnedItemSnapshot } from "@/importers/dota-vpk/item-snapshot";
import { readPinnedGameplayVersion } from "@/importers/dota-vpk/gameplay-version";
import { withoutSourceLayout } from "@/importers/keyvalues/data";
import type { EntityVersionSnapshot } from "@/domain/entity-version-diff";
import { canonicalJsonSha256 } from "@/lib/hash";
import {
  CATALOG_PROJECTION,
  populateCatalogVersion,
  type ProjectionMeta,
} from "../catalog-version-snapshot";
import type { VerifiedReadSnapshot } from "../environment/contract";

export interface ReviewSnapshot {
  identity: ProjectionMeta & {
    steamSha256: string;
    semanticSha256: string;
    patch: string | null;
    unitSha256: string | null;
    itemSha256: string | null;
  };
  catalog: EntityVersionSnapshot;
  items: Map<string, string>;
}

export async function readReviewSnapshot(
  db: VerifiedReadSnapshot,
  id: string,
): Promise<ReviewSnapshot> {
  const {
    rows: [meta],
  } = await db.query<
    ProjectionMeta & { steamSha256: string; semanticSha256: string }
  >(
    `SELECT v.id AS "datasetVersionId", s.source_commit AS "sourceCommit",
        s.source_repository AS "sourceRepository", s.client_version AS "clientVersion",
        v.importer_version AS "importerVersion", v.target_schema_version AS "schemaVersion",
        v.semantic_sha256 AS "semanticSha256", f.raw_sha256 AS "steamSha256",
        h.asset_dataset_version_id AS "assetDatasetVersionId"
       FROM hero_catalog_dataset_versions v JOIN source_snapshots s ON s.id=v.source_snapshot_id
       JOIN source_snapshot_files f ON f.source_snapshot_id=s.id AND f.source_path='steam.inf'
       JOIN asset_dataset_heads h ON h.catalog_dataset_version_id=v.id
       WHERE v.id=$1 AND v.gate_status<>'red' AND v.review_status<>'rejected'`,
    [id],
  );
  if (!meta) throw new Error(`无法核验技能作用对应的目录与素材 ${id}`);
  const pinned = {
    source_commit: meta.sourceCommit,
    raw_sha256: meta.steamSha256,
  };
  const [units, items, patch] = await Promise.all([
    readPinnedUnitSnapshot(meta, pinned),
    readPinnedItemSnapshot(meta, pinned),
    readPinnedGameplayVersion(meta.sourceCommit, meta.steamSha256),
  ]);
  const catalog: EntityVersionSnapshot = {
    version: `c:${id}`,
    implementation: { projection: CATALOG_PROJECTION },
    groups: {},
  };
  await populateCatalogVersion(db, catalog, meta, units);
  return {
    identity: {
      ...meta,
      patch,
      unitSha256: units?.units.length
        ? canonicalJsonSha256((units.provenance as { files: unknown }).files)
        : null,
      itemSha256: items?.items.length
        ? canonicalJsonSha256((items.provenance as { files: unknown }).files)
        : null,
    },
    catalog,
    items: new Map(
      items?.items.map((item) => [
        item.internalName,
        canonicalJsonSha256(
          withoutSourceLayout(JSON.parse(JSON.stringify(item))),
        ),
      ]),
    ),
  };
}
