import { peerPreview } from "@/config/peer-preview";
import { readUnitSnapshot } from "@/server/repositories/units";
import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { insideFile } from "@/importers/dota-map/files";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { VISION_SCENE_FORMAT } from "@/domain/map/vision";
import { readVisionPresets } from "./vision-presets";
import { mapDisplayIcons } from "./package-icons";
import { readRoutingData } from "./navigation";
import { loadLocalEnv } from "@/config/env";
import { templateCampTitle } from "@/importers/dota-map/economy";
import { parseOverview } from "@/importers/dota-map/adapter";
import { getCatalogMeta } from "@/server/repositories/heroes";
import { getGameplayVersion } from "@/server/services/gameplay-version";
import { getWebDatabase } from "@/server/db/client";
import { loadMapAsset, loadMapPackage, readCollection } from "./packages";
const exec = promisify(execFile);
export const mapSha = (bytes: string | Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

// A local map can use a newer client than the Catalog. The peer manifest
// and its coverage must continue to describe only the exchangeable files.
async function mapCollection() {
  const preview = await peerPreview();
  if (!preview) return process.env.DOTA_MAP_COLLECTION_PATH;
  const pointer = await insideFile(preview.root, "local-map.json").catch(
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null;
      throw e;
    },
  );
  if (!pointer) return preview.collection;
  const { base, index } = JSON.parse(await readFile(pointer, "utf8"));
  if (base !== preview.index) return preview.collection;
  if (typeof index !== "string" || !/^[a-f0-9]{64}$/.test(index))
    throw Error("Invalid local map index");
  const path = await insideFile(preview.root, "maps-" + index + ".json");
  if (mapSha(await readFile(path)) !== index)
    throw Error("Damaged local map index");
  return path;
}

export async function readMapPackage(id?: string) {
  loadLocalEnv();
  return loadMapPackage(
    await mapCollection(),
    process.env.DOTA_MAP_DATA_PATH,
    id,
  );
}
export async function readMapImage(
  id?: string,
  name = "overview.webp",
  revision: string | null = null,
) {
  loadLocalEnv();
  return loadMapAsset(
    await mapCollection(),
    process.env.DOTA_MAP_DATA_PATH,
    id,
    name,
    revision,
  );
}
export async function getMapVersions() {
  loadLocalEnv();
  const path = await mapCollection();
  if (!path) return null;
  const collection = await readCollection(path);
  return {
    defaultVersion: collection.defaultVersion,
    versions: collection.versions.map(({ id, patch, clientVersion }) => ({
      id,
      patch,
      clientVersion,
    })),
  };
}
export async function getMapPageData(id?: string, catalogId?: string | null) {
  try {
    const pkg = await readMapPackage(id);
    if (pkg) {
      const { watcherRules, visions, ...routing } = await readRoutingData(
        pkg.root,
        pkg.map,
      );
      const meta =
        catalogId === null
          ? null
          : await getCatalogMeta(catalogId).catch(() => null);
      const catalogPatch = meta
        ? await getGameplayVersion(
            meta.datasetVersionId,
            meta.sourceCommit,
          ).catch(() => null)
        : null;
      const unitSnapshot =
        meta && meta.clientVersion === pkg.map.economy?.clientVersion
          ? await readUnitSnapshot(meta).catch(() => null)
          : null;
      const unitNames = unitSnapshot
        ? Object.fromEntries(
            unitSnapshot.units.map((unit) => [
              unit.internalName,
              { "zh-CN": unit.zhName, en: unit.enName },
            ]),
          )
        : undefined;
      const mapIcons = await mapDisplayIcons(pkg.root, pkg.map, pkg.revision);
      const assetUrl = (name: string) =>
        `/map/assets/${name}?v=${pkg.revision}${pkg.id ? `&version=${encodeURIComponent(pkg.id)}` : ""}`;
      return {
        revision: pkg.revision,
        id: pkg.id,
        image: pkg.map.image,
        provenance: pkg.map.provenance,
        catalogPatch,
        catalogClient: meta?.clientVersion ?? null,
        data: {
          mapVersion:
            pkg.map.provenance.public_source?.patch ??
            pkg.id ??
            pkg.map.provenance.client_version ??
            pkg.revision.slice(0, 12),
          mapIcons,
          visionPresets: meta
            ? await readVisionPresets(meta, mapIcons)
            : undefined,
          visionResource: {
            url: `/api/map/vision?${new URLSearchParams({ version: pkg.id ?? "", revision: pkg.revision, format: VISION_SCENE_FORMAT })}`,
            datasetRevision: pkg.revision,
          },
          unitNames,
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
          imageUrl: assetUrl("overview.webp"),
          rasterLayers: pkg.map.rasterLayers.map((layer) => ({
            ...layer,
            url: assetUrl(layer.file),
          })),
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
      if (mapSha(await read("steam.inf")) !== record.raw_sha256) continue;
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
