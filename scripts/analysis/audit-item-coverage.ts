import { getStgDataSource, stgEnvironment } from "@/development/stg";
import { visibleCatalogs } from "@/server/catalog-visibility";
import { getWebDatabase } from "@/server/db/client";
import { getItemOverview } from "@/server/repositories/items";
import { itemCoverage } from "@/importers/dota-vpk/item-coverage";

// Use the same verified read role, release visibility and asset version as the UI.
async function main() {
  Object.assign(process.env, stgEnvironment(getStgDataSource()), {
    MEDOTA2_PROCESS_ROLE: "web",
  });
  const db = await getWebDatabase();
  try {
    const versions = await db.query<{
      id: string;
      client: string;
      commit: string;
    }>(
      visibleCatalogs(db.identity.environment) +
        " SELECT id, client, commit FROM visible_catalogs ORDER BY client DESC, id",
    );
    if (!versions.rows.length) throw new Error("No visible item catalogs.");
    const reports = [];
    for (const version of versions.rows) {
      const { meta, snapshot, imageVersion } = await getItemOverview(
        version.id,
      );
      if (!meta || !snapshot) {
        reports.push({ ...version, unavailable: true });
        process.exitCode = 2;
        continue;
      }
      const { rows } = await db.query<{
        item_key: string;
        lods: number;
        native_client: string | null;
      }>(
        `SELECT b.item_key, b.provenance->>'client_version' AS native_client, count(DISTINCT v.lod_key) FILTER (WHERE blob.content_sha256 IS NOT NULL)::int AS lods
      FROM item_asset_bindings b
      LEFT JOIN asset_variants v ON v.asset_object_id=b.asset_object_id AND v.lod_key IN ('original','w64','w128','w256')
      LEFT JOIN asset_blobs blob ON blob.content_sha256=v.blob_sha256
      WHERE b.dataset_version_id=$1 GROUP BY b.item_key,b.provenance->>'client_version'`,
        [imageVersion],
      );
      const complete = new Set(
        rows.filter((r) => r.lods === 4).map((r) => r.item_key),
      );
      const missing = snapshot.items
        .filter((i) => !complete.has(i.internalName))
        .map((i) => i.internalName);
      reports.push({
        ...version,
        coverage: itemCoverage(snapshot, meta),
        images: {
          imageVersion,
          complete: snapshot.items.length - missing.length,
          missing,
          native: rows.filter((r) => r.native_client === meta.clientVersion)
            .length,
        },
        provenance: snapshot.provenance,
      });
    }
    console.log(JSON.stringify(reports, null, 2));
  } finally {
    await db.end();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
