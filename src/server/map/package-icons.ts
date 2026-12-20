import "server-only";
import type { MapPackage } from "@/domain/map/schema";
import { templateKey, templateLayout } from "./map-template";
import manifest from "@/data/map/package-icons.v1.json";
import { MAP_ICON_PROVIDER, type MapIconSet } from "@/domain/map/icons";
import { getWebDatabase } from "@/server/db/client";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";
import { ResourceCache } from "@/lib/resource-cache";
import { sha256 } from "@/importers/dota-map/files";

const byKey = new Map(manifest.assets.map((asset) => [asset.key, asset]));
type IconImage = {
  content: Buffer;
  content_sha256: string;
  mime_type: string;
  logical_path: string;
};
type Database = Awaited<ReturnType<typeof getWebDatabase>>;
// The map and its image handlers may be loaded by separate module graphs.
// Never share bytes across database instances, sizes or object identities.
type MarkerCaches = WeakMap<Database, ResourceCache<IconImage>>;
const runtime = globalThis as typeof globalThis & {
  medota2MapMarkers?: MarkerCaches;
};
const markerCaches: MarkerCaches = (runtime.medota2MapMarkers ??=
  new WeakMap());
const markerId = (key: string, hash: string) =>
  JSON.stringify([MAP_ICON_PROVIDER, key, hash]);

async function availableIcons(used: Set<string>) {
  const db = await getWebDatabase();
  let cache = markerCaches.get(db);
  if (!cache) {
    cache = new ResourceCache<IconImage>({
      entries: 64,
      bytes: 2 * 1024 * 1024,
      sizeOf: (image) => image.content.byteLength,
    });
    markerCaches.set(db, cache);
  }
  const missing = [...used].filter((key) => {
    const asset = byKey.get(key);
    return asset && !cache.has(markerId(key, asset.objectSha256));
  });
  // Fetch the small marker originals with the existing availability read.
  // Match readMapPackageIcon's no-width choice. The library stays on demand.
  const { rows } = await db.query<
    Omit<IconImage, "content"> & {
      key: string;
      hash: string;
      content: Buffer | null;
    }
  >(
    `SELECT o.metadata->>'map_icon_key' AS key, o.object_sha256 AS hash,
       o.logical_path, image.mime_type, image.content_sha256,
       CASE WHEN o.metadata->>'map_icon_key' = ANY($2::text[])
            AND octet_length(image.content) <= 65536 THEN image.content END AS content
     FROM asset_objects o
     JOIN LATERAL (
       SELECT b.content, b.content_sha256, b.mime_type
       FROM asset_variants v JOIN asset_blobs b ON b.content_sha256=v.blob_sha256
       WHERE v.asset_object_id=o.id
       ORDER BY CASE WHEN v.lod_key='original' THEN 0 ELSE 1 END, b.width DESC LIMIT 1
     ) image ON true
     WHERE o.provider_version=$1`,
    [MAP_ICON_PROVIDER, missing.slice(0, 64)],
  );
  const available = new Set<string>();
  for (const { key, hash, content, ...image } of rows) {
    if (byKey.get(key)?.objectSha256 !== hash) continue;
    available.add(key);
    if (content && used.has(key) && sha256(content) === image.content_sha256)
      cache.set(markerId(key, hash), { ...image, content }, 60_000);
  }
  return available;
}
export function packageIconUrl(key: string) {
  const asset = byKey.get(key);
  return asset ? `/map/icons/${key}?v=${asset.objectSha256}` : null;
}
export function hasNativeMapIcons(meta: ActiveDatasetMeta) {
  return (
    meta.clientVersion === manifest.clientVersion &&
    manifest.catalogs.some(
      (c) =>
        c.id === meta.datasetVersionId && c.sourceCommit === meta.sourceCommit,
    )
  );
}
export function nativeHeroIconUrl(meta: ActiveDatasetMeta, key: string) {
  return hasNativeMapIcons(meta)
    ? packageIconUrl(`minimap_heroicon_${key}`)
    : null;
}
export function mapPackageIcons(
  clientVersion: string | null,
  revision: string,
): MapIconSet | undefined {
  if (
    clientVersion !== manifest.clientVersion ||
    revision !== manifest.mapRevision
  )
    return undefined;
  return { ...artwork(), points: manifest.points, missing: manifest.missing };
}
function artwork() {
  return {
    bundleVersion: manifest.bundleVersion,
    icons: manifest.assets.map((a) => ({
      key: a.key,
      label: a.label,
      group: a.group as MapIconSet["icons"][number]["group"],
      url: packageIconUrl(a.key)!,
      width: a.width,
      height: a.height,
    })),
  };
}
// Keep the original Valve bundle and its coverage report intact.
function withShrines(map: MapPackage, assets: MapIconSet): MapIconSet {
  const shrineIds = new Set(
    map.points
      .filter((p) => p.kind === "wisdom" && !assets.points[p.id])
      .map((p) => p.id),
  );
  if (!shrineIds.size) return assets;
  const key = "medota2_wisdom";
  const points = { ...assets.points };
  for (const id of shrineIds) points[id] = key;
  return {
    ...assets,
    points,
    missing: assets.missing.filter((id) => !shrineIds.has(id)),
    icons: [
      ...assets.icons,
      {
        key,
        label: "Medota2 · Wisdom Shrine",
        group: "map",
        url: "/map-wisdom.svg",
        width: 32,
        height: 32,
      },
    ],
  };
}
// Availability belongs to the fixed provider. Only the choice of small
// originals to fetch in the same query depends on the map's point keys.
export async function readMarkerAvailability(
  used = new Set(Object.values(manifest.points)),
) {
  try {
    return await availableIcons(used);
  } catch (error) {
    console.warn(
      "Map icon template unavailable",
      error instanceof Error ? error.name : "database",
    );
    return new Set<string>();
  }
}

export async function mapDisplayIcons(
  root: string,
  map: MapPackage,
  revision: string,
  availability?: Promise<Set<string>>,
): Promise<MapIconSet> {
  const native = mapPackageIcons(map.provenance.client_version, revision);
  const layout = native ? null : await templateLayout(root, map);
  const candidates = new Map<string, string>();
  if (layout)
    for (const p of map.points) {
      if (p.kind === "tree") continue;
      const key = templateKey(p, layout);
      if (key) candidates.set(p.id, key);
    }
  const available = await (availability ??
    readMarkerAvailability(
      new Set(native ? Object.values(native.points) : candidates.values()),
    ));
  if (native) return withShrines(map, native);
  const assets = artwork();
  const points: Record<string, string> = {},
    missing: string[] = [];
  for (const p of map.points) {
    if (p.kind === "tree") continue;
    const key = candidates.get(p.id);
    if (key && available.has(key)) points[p.id] = key;
    else if (key || p.kind !== "other") missing.push(p.id);
  }
  return withShrines(map, {
    ...assets,
    templatePatch: "7.41f",
    icons: assets.icons.filter((i) => available.has(i.key)),
    points,
    missing,
  });
}
export async function readMapPackageIcon(
  key: string,
  hash: string,
  width: number | null,
) {
  if (byKey.get(key)?.objectSha256 !== hash) return null;
  const db = await getWebDatabase();
  if (width === null) {
    const cached = markerCaches.get(db)?.peek(markerId(key, hash));
    if (cached) return cached;
  }
  const result = await db.query<IconImage>(
    `SELECT b.content, b.content_sha256, b.mime_type, o.logical_path FROM asset_objects o JOIN asset_variants v ON v.asset_object_id=o.id JOIN asset_blobs b ON b.content_sha256=v.blob_sha256 WHERE o.object_sha256=$1 AND o.provider_version=$2 AND o.metadata->>'map_icon_key'=$3 ORDER BY CASE WHEN $4::int IS NULL THEN CASE WHEN v.lod_key='original' THEN 0 ELSE 1 END WHEN b.width >= $4::int THEN 0 ELSE 1 END, CASE WHEN $4::int IS NOT NULL AND b.width >= $4::int THEN b.width END ASC NULLS LAST, b.width DESC LIMIT 1`,
    [hash, MAP_ICON_PROVIDER, key, width],
  );
  return result.rows[0] ?? null;
}
