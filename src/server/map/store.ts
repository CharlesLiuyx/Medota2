import { peerPreview } from "@/config/peer-preview";
import { readUnitSnapshot } from "@/server/repositories/units";
import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import "server-only";
import { sha256 } from "@/importers/dota-map/files";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { VISION_SCENE_FORMAT } from "@/domain/map/vision";
import { readVisionPresets } from "./vision-presets";
import { mapDisplayIcons, readMarkerAvailability } from "./package-icons";
import { isDatasetVersionId } from "@/domain/dataset-version";
import { readRoutingData } from "./navigation";
import { mapCollection, readMapPackage } from "./collection";
import { templateCampTitle } from "@/importers/dota-map/economy";
import { parseOverview } from "@/importers/dota-map/adapter";
import { getCatalogMeta } from "@/server/repositories/heroes";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { getWebDatabase } from "@/server/db/client";
import {
  loadMapAsset,
  loadMapPackage,
  readCollection,
  smallRasterBytes,
} from "./packages";
import {
  fitMapOverview,
  fittedOverviewUrl,
  hasFittedOverview,
} from "./overview";
import type { MapViewData } from "@/domain/map/schema";
import type { ViewportManifest } from "@/domain/viewport-assets";
const exec = promisify(execFile);

/** Prepare the selected map's fit and routing projection. Map visits still
 * check the collection and all source bytes before reusing either result. */
export async function warmMapOverview(id: string) {
  try {
    const path = await mapCollection();
    if (!path) return;
    const collection = await readCollection(path);
    const entry = collection.versions.find((v) => v.id === id);
    if (!entry || hasFittedOverview(entry.revision)) return;
    await Promise.allSettled([
      loadMapAsset(path, undefined, id, "overview.webp", entry.revision).then(
        (image) => image && fitMapOverview(image),
      ),
      loadMapPackage(path, undefined, id).then(
        (pkg) => pkg && readRoutingData(pkg.root, pkg.map),
      ),
    ]);
  } catch {
    // An unavailable map never affects the roster. A map visit retries.
  }
}

function mapImages(
  pkg: NonNullable<Awaited<ReturnType<typeof readMapPackage>>>,
) {
  const assetUrl = (name: string) =>
    `/map/assets/${name}?v=${pkg.revision}${pkg.id ? `&version=${encodeURIComponent(pkg.id)}` : ""}`;
  return {
    imageUrl: assetUrl("overview.webp"),
    overviewUrl: fittedOverviewUrl(pkg.revision, pkg.id),
    rasterLayers: pkg.map.rasterLayers.map((layer) => ({
      ...layer,
      url: assetUrl(layer.file),
    })),
  };
}

/** Only textures and marker keys actually used by this map. No vision data,
 * hero portraits, full-size zoom texture or icon library. */
export async function getMapViewport(
  id: string,
  limit: number,
): Promise<ViewportManifest> {
  const pkg = await readMapPackage(id);
  if (!pkg) return { assets: [] };
  const { overviewUrl, rasterLayers } = mapImages(pkg);
  const icons = await mapDisplayIcons(pkg.root, pkg.map, pkg.revision);
  const used = new Set(Object.values(icons.points));
  return {
    assets: icons.icons
      .filter((icon) => used.has(icon.key))
      .slice(0, limit)
      .map((icon) => ({
        src: icon.url,
        sizes: "native",
        unoptimized: true,
      })),
    rasters: [
      { url: overviewUrl },
      ...rasterLayers.map((layer) => ({
        url: layer.url,
        heightPalette: layer.id === "height",
      })),
    ],
  };
}

async function readMapCatalog(
  meta: NonNullable<Awaited<ReturnType<typeof getCatalogMeta>>>,
  icons: MapViewData["mapIcons"],
  economyClient?: string | null,
) {
  try {
    // Let Next flush the interactive scene before preparing unit and item
    // catalogs. Those cold file reads can otherwise stall chunk requests.
    await yieldToRequests();
    const [units, visionPresets] = await Promise.all([
      meta.clientVersion === economyClient
        ? readUnitSnapshot(meta).catch(() => null)
        : null,
      readVisionPresets(meta, icons),
    ]);
    const unitNames = units
      ? Object.fromEntries(
          units.units.map((unit) => [
            unit.internalName,
            { "zh-CN": unit.zhName, en: unit.enName },
          ]),
        )
      : undefined;
    return { unitNames, visionPresets };
  } catch (error) {
    console.error(
      "Map catalog rejected",
      error instanceof Error ? error.message : "Invalid catalog",
    );
    return { unavailable: true as const };
  }
}

// Overlap the visible catalog and fixed marker provider checks with the
// release index. Neither determines which map the visitor may actually see.
export function prepareMapSources(release: string | string[] | undefined) {
  if (
    typeof release !== "string" ||
    !release.startsWith("c:") ||
    !isDatasetVersionId(release.slice(2)) ||
    process.env.MEDOTA2_WORKBENCH_MAPS_ONLY === "1"
  )
    return;
  const catalogId = release.slice(2);
  return {
    catalogId,
    catalog: getCatalogMeta(catalogId).catch(() => null),
    markers: readMarkerAvailability(),
  };
}

export async function getMapPageData(
  id?: string,
  catalogId?: string | null,
  prepared?: ReturnType<typeof prepareMapSources>,
) {
  try {
    const sources = prepared?.catalogId === catalogId ? prepared : undefined;
    const pkg = await readMapPackage(id);
    if (pkg) {
      const images = mapImages(pkg);
      const [
        { watcherRules, visions, ...routing },
        meta,
        mapIcons,
        rasterLayers,
      ] = await Promise.all([
        readRoutingData(pkg.root, pkg.map),
        sources?.catalog ??
          (catalogId === null
            ? null
            : getCatalogMeta(catalogId).catch(() => null)),
        mapDisplayIcons(pkg.root, pkg.map, pkg.revision, sources?.markers),
        Promise.all(
          images.rasterLayers.map(async (layer) => ({
            ...layer,
            base64: await smallRasterBytes(pkg.root, layer).catch(
              () => undefined,
            ),
          })),
        ),
      ]);
      // The camera, routing grid and overlays do not depend on a VPK
      // lookup for unit names or the definitions of potential vision sources.
      const catalogRequest = meta
        ? readMapCatalog(meta, mapIcons, pkg.map.economy?.clientVersion)
        : undefined;
      return {
        revision: pkg.revision,
        id: pkg.id,
        image: pkg.map.image,
        provenance: pkg.map.provenance,
        catalogRequest,
        catalogClient: meta?.clientVersion ?? null,
        data: {
          mapVersion:
            pkg.map.provenance.public_source?.patch ??
            pkg.id ??
            pkg.map.provenance.client_version ??
            pkg.revision.slice(0, 12),
          mapIcons,
          visionResource: {
            url: `/api/map/vision?${new URLSearchParams({ version: pkg.id ?? "", revision: pkg.revision, format: VISION_SCENE_FORMAT })}`,
            datasetRevision: pkg.revision,
          },
          campTitles: pkg.map.economy?.rosterBuild
            ? Object.fromEntries(
                pkg.map.economy.groups.flatMap((group) => {
                  const title = templateCampTitle(group);
                  return title ? [[group.id, title]] : [];
                }),
              )
            : undefined,
          routing,
          watcherRules,
          visions,
          bounds: pkg.map.bounds,
          zones: pkg.map.zones,
          economy: pkg.map.economy,
          geometry:
            pkg.map.geometry ??
            (await peerPreview())?.overlays?.[pkg.revision]?.geometry,
          timings: pkg.map.timings,
          lanePaths: pkg.map.lanePaths,
          points: pkg.map.points.map((point) => ({
            ...point,
            properties: {
              subType: point.properties.subType ?? "",
              mapunitname: point.properties.mapunitname ?? "",
              targetname: point.properties.targetname ?? "",
              volumename:
                point.properties.volumename ??
                point.properties.triggerName ??
                "",
            },
          })),
          ...images,
          rasterLayers,
          clientVersion: pkg.map.provenance.client_version,
          coverage: pkg.map.coverage,
        },
        error: null,
      };
    }
  } catch (error) {
    console.error(
      "Map package rejected",
      error instanceof Error ? error.message : "Invalid package",
    );
    return { data: null, error: "地图资料校验失败，请重新导入完整资源。" };
  }
  if (id || process.env.DOTA_MAP_COLLECTION_PATH)
    return { data: null, error: "所选地图版本未收录，请选择已收录的版本。" };
  // Only read the immutable overview matching the selected catalog's steam.inf.
  const meta = catalogId === null ? null : await getCatalogMeta(catalogId);
  if (!meta || !/^[a-f0-9]{40}$/.test(meta.sourceCommit))
    return { data: null, error: null };
  const db = await getWebDatabase();
  const result = await db.query<{ raw_sha256: string; source_commit: string }>(
    `SELECT f.raw_sha256, s.source_commit FROM source_snapshot_files f JOIN source_snapshots s ON s.id=f.source_snapshot_id JOIN hero_catalog_dataset_versions v ON v.source_snapshot_id=s.id WHERE v.id=$1 AND f.source_path='steam.inf'`,
    [meta.datasetVersionId],
  );
  const record = result.rows[0];
  if (!record || record.source_commit !== meta.sourceCommit)
    return { data: null, error: null };
  const roots = pinnedVpkRoots(meta.sourceCommit);
  for (const root of roots) {
    try {
      const read = async (path: string) =>
        (
          await exec(
            "git",
            ["-C", root, "show", `${meta.sourceCommit}:${path}`],
            { timeout: 5000, maxBuffer: 1024 * 1024 },
          )
        ).stdout;
      if (sha256(await read("steam.inf")) !== record.raw_sha256) continue;
      const overview = parseOverview(await read("resource/overviews/dota.txt"));
      return {
        data: {
          bounds: overview.bounds,
          points: [],
          imageUrl: null,
          clientVersion: meta.clientVersion,
          coverage: null,
        },
        error: null,
      };
    } catch {
      continue;
    }
  }
  return { data: null, error: null };
}
