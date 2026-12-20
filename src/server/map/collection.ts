import "server-only";
import { readFile } from "node:fs/promises";
import { loadLocalEnv } from "@/config/env";
import { peerPreview } from "@/config/peer-preview";
import { insideFile, sha256 } from "@/importers/dota-map/files";
import { fittedOverviewUrl } from "./overview";
import { loadMapAsset, loadMapPackage, readCollection } from "./packages";

// Keep version resolution and image requests independent of the map viewer,
// marker library and hero, unit and item projections.
// A local map can use a newer client than the Catalog. The peer manifest
// and its coverage must continue to describe only the exchangeable files.
export async function mapCollection() {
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
  if (sha256(await readFile(path)) !== index)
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
    versions: collection.versions.map(
      ({ id, patch, clientVersion, revision }) => ({
        overviewUrl: fittedOverviewUrl(revision, id),
        id,
        patch,
        clientVersion,
      }),
    ),
  };
}
