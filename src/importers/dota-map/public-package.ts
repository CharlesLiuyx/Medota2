import sharp from "sharp";
import { z } from "zod";
import { mapPackageSchema } from "@/domain/map/schema";
import { sha256 } from "./files";
import { parseSloppyBounds, parseSloppyMap } from "./sloppy";
export function publicPaths(revision: string) {
  return [
    "data/map/patch_maps.json",
    "data/map/renders.json",
    "data/terrain_map_meta.json",
    `data/map/mapdata_${revision.replace(".", "")}.json`,
    `icons/maps/map_${revision}.webp`,
    "LICENSE",
  ];
}
export async function publicPackage(
  commit: string,
  revision: string,
  input: Map<string, Buffer>,
  importedAt: string,
) {
  const paths = publicPaths(revision),
    patch = revision.split("-")[0];
  const files = paths.map((path) => ({
    path,
    sha256: sha256(input.get(path)!),
  }));
  const json = async (path: string) =>
    JSON.parse(input.get(path)!.toString("utf8"));
  const identity = z
    .object({
      patches: z.record(
        z.string(),
        z.object({
          sha1: z.string().regex(/^[a-f0-9]{40}$/),
          manifest: z.string().regex(/^\d+$/),
        }),
      ),
    })
    .parse(await json(paths[0])).patches[revision];
  if (!identity) throw new Error("Patch has no VPK identity");
  const renders = z
    .object({ pictures: z.record(z.string(), z.string()) })
    .parse(await json(paths[1]));
  if (renders.pictures[revision] !== "sfm")
    throw new Error(
      "Expected this patch's own SFM render; alternate engine/borrowed render requires separate review",
    );
  const entities = parseSloppyMap(
    await json(paths[3]),
    revision,
    identity.sha1,
    identity.manifest,
    paths[3],
  );
  const bytes = input.get(paths[4])!;
  const image = await sharp(bytes).metadata();
  if (image.format !== "webp" || image.width !== 4096 || image.height !== 4096)
    throw new Error("Expected original 4096px WebP; never upscale a preview");
  const map = mapPackageSchema.parse({
    schemaVersion: 1,
    mapName: "dota",
    bounds: parseSloppyBounds(await json(paths[2])),
    image: {
      file: "overview.webp",
      width: image.width,
      height: image.height,
      sha256: sha256(bytes),
    },
    points: entities.points,
    zones: entities.zones,
    provenance: {
      source_repository: "https://github.com/sikleq/Sloppy",
      source_commit: commit,
      source_path: paths,
      client_version: null,
      imported_at: importedAt,
      importer_version: "sloppy-map/2",
      schema_version: "map-v1",
      files,
      public_source: {
        patch,
        revision,
        verification: "source-declared",
        map_sha1: identity.sha1,
        steam_depot: "373301",
        steam_manifest: identity.manifest,
        attribution:
          "Map render and VPK extraction: sikleq/Sloppy. Dota 2 assets: Valve.",
      },
    },
    coverage: {
      terrain: "source-filmmaker",
      entities: "static-point-entities",
      navigation: false,
      elevation: false,
      vision: false,
      skippedEntities: entities.skippedEntities,
      unknownClasses: entities.unknownClasses,
    },
  });
  return map;
}

export function mapRevisions(patch: string, index: unknown) {
  if (!/^\d+\.\d+[a-z]?$/.test(patch)) throw Error("Invalid gameplay patch");
  const { patches } = z
    .object({ patches: z.record(z.string(), z.unknown()) })
    .parse(index);
  return Object.keys(patches)
    .filter(
      (r) =>
        r.split("-")[0] === patch && /^\d+\.\d+[a-z]?(?:-v[1-9]\d*)?$/.test(r),
    )
    .sort();
}
export function optionalLayers(revision: string) {
  const code = revision.replace(".", "");
  return [
    "data/map/gridnav_" + code + ".gnv.gz",
    "data/map/heights_" + code + ".png",
    "data/terrain/terrain_diff_" + revision + ".json",
    "icons/maps/nowards_" + revision + ".png",
    ...Array.from(
      { length: 7 },
      (_, i) => "icons/maps/heights_" + revision + "_" + i + ".png",
    ),
    "data/rules/camp_table.json",
    "data/rules/camp_names.json",
  ];
}
