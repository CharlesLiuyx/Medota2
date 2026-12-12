import { parseSloppyMap } from "@/importers/dota-map/sloppy";
import { publicGeometry } from "@/importers/dota-map/public-geometry";
import {
  lanePaths,
  publicEconomy,
  campTimings,
} from "@/importers/dota-map/economy";
import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import { gitFiles } from "../data-sync/dependencies";
import { readRoutingData } from "@/server/map/navigation";
import { readVisionScene } from "@/server/map/vision";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { mapPackageSchema } from "@/domain/map/schema";
import { publicPackage } from "@/importers/dota-map/public-package";
import {
  publicNavigation,
  decodeHeight,
  publicHeightPath,
  publicNavPath,
  renderTerrain,
} from "@/importers/dota-map/public-terrain";
import { loadMapPackage, readCollection } from "@/server/map/packages";
import { mapDigest, inspectMaps, verifyMapManifest } from "../data-sync/maps";
import {
  assertPublishableText,
  canonical,
  digest,
  sha256,
  type SnapshotManifest,
} from "../data-sync/protocol";
import {
  atomicJson,
  putFile,
  verifiedFile,
  blobPath,
} from "../data-sync/files";
import { repositoryRoot } from "../data-sync/git";
import { pin } from "./catalog";
import { category, readFiles, type Catalog } from "./collect";
import { type Manifest, type Entry, manifestSchema } from "./protocol";
import { check } from "./storage";

export async function verifyModules(root: string, m: Manifest, base: Catalog) {
  manifestSchema.parse(m);
  if (Object.keys(base.modules).some((k) => !m.modules[k]))
    throw Error("Missing catalog module");
  await check(root, m);
  for (const [key, e] of Object.entries(m.modules)) {
    const src = base.modules[key];
    if (
      !src ||
      e.commit !== src.commit ||
      e.patch !== src.patch ||
      e.revision !== src.revision ||
      e.mapSha1 !== src.mapSha1
    )
      throw Error("Source mismatch: " + key);
    if (e.origin === "catalog") {
      const expected =
        src.kind === "icons"
          ? {
              ...src,
              needs: src.needs.map((n) => ({
                ...n,
                capability: "game-images",
              })),
            }
          : src;
      if (digest(e) !== digest(src) && digest(e) !== digest(expected))
        throw Error("Catalog changed, refresh the baseline: " + key);
      continue;
    }
    const data = await readFiles(root, e);
    if (e.origin === "sloppy") {
      const spec = pin(e.patch);
      if (
        !spec ||
        spec.commit !== e.source ||
        spec.mapSha1 !== e.mapSha1 ||
        e.needs.length ||
        e.count !== e.files.length
      )
        throw Error("Invalid public map origin");
      const expected = Object.entries(spec.files).filter(
        ([p]) => category(p, spec.revision) === e.kind,
      );
      if (
        !expected.length ||
        expected.length !== e.files.length ||
        expected.some(
          ([path, hash]) => !data.has(path) || sha256(data.get(path)!) !== hash,
        )
      )
        throw Error("Incomplete pinned map module: " + key);
      for (const [path, b] of data) {
        if (path.endsWith(".gnv.gz")) publicNavigation(b);
        if (path.startsWith("data/map/heights_")) await decodeHeight(b);
        if (
          path.startsWith("data/terrain/terrain_diff_") &&
          JSON.parse(b.toString()).newVer !== spec.revision
        )
          throw Error("Terrain revision mismatch");
        if (path.startsWith("icons/maps/") && path.endsWith(".png"))
          await sharp(b, { limitInputPixels: 16777216 }).raw().toBuffer();
      }
      if (e.kind === "map")
        await publicPackage(spec.commit, spec.revision, data, spec.importedAt!);
    } else if (e.origin === "valve" && e.kind === "icons") {
      const keys = new Set([...data.keys()].map((p) => p.split("/")[0]));
      const missing = src.needs.map((n) => n.reason);
      if (
        data.size !== keys.size * 5 ||
        e.count !== src.count + keys.size ||
        digest(e.needs.map((n) => n.reason)) !==
          digest(missing.filter((k) => !keys.has(k)))
      )
        throw Error("Invalid image coverage");
      for (const k of keys) {
        if (!missing.includes(k)) throw Error("Unexpected item key");
        const evidence = JSON.parse(data.get(k + "/source.json")!.toString());
        if (
          evidence.source_sha256 !== sha256(data.get(k + "/original")!) ||
          (evidence.client_version &&
            (evidence.client_version !== e.client ||
              evidence.source_revision !== e.revision))
        )
          throw Error("Item source mismatch");
        for (const lod of ["original", "w64", "w128", "w256"]) {
          const image = sharp(data.get(k + "/" + lod)!, {
            limitInputPixels: 16777216,
          });
          const info = await image.metadata();
          if (
            !info.format ||
            !["png", "jpeg", "webp"].includes(info.format) ||
            !info.width ||
            !info.height ||
            (lod !== "original" &&
              (info.format !== "webp" || info.width > Number(lod.slice(1))))
          )
            throw Error("Invalid image");
          await image.raw().toBuffer();
        }
      }
    } else if (e.origin === "local-map" && e.kind === "native") {
      const pkg = mapPackageSchema.parse(
        JSON.parse(data.get("map.json")!.toString()),
      );
      if (
        pkg.provenance.native_source?.map_sha1 !== e.mapSha1 ||
        pkg.provenance.client_version !== e.client ||
        pkg.provenance.native_source?.source_revision !== e.revision ||
        pkg.provenance.public_source?.patch !== e.patch
      )
        throw Error("Native map identity mismatch");
      const evidence = JSON.parse(
        data.get("source/extraction.json")!.toString(),
      );
      if (
        e.count !== 1 ||
        e.needs.length ||
        evidence.source_repository !== "steam:570" ||
        evidence.map_vpk_verified !== true ||
        evidence.client_version !== e.client ||
        evidence.source_revision !== e.revision ||
        evidence.map_sha1 !== e.mapSha1 ||
        !evidence.archives?.some(
          (a: { path: string; sha256: string }) =>
            a.path === "maps/dota.vpk" &&
            a.sha256 === pkg.provenance.native_source?.map_sha256,
        )
      )
        throw Error("Invalid native map evidence");
      for (const [path, b] of data) {
        if (/\.(vpk|env|pem|exe|dll|key|bat|ps1)$/i.test(path))
          throw Error("Unexpected map package file");
        if (/\.(json|txt|vents|inf)$/i.test(path))
          assertPublishableText(b.toString(), path);
      }
      await verifyMapManifest({ files: e.files }, async (f) =>
        data.get(f.path)!,
      );
    } else throw Error("Unsupported supplement: " + key);
  }
}

async function appendLayers(
  files: Map<string, Buffer>,
  modules: Entry[],
  root: string,
  commit: string,
) {
  const map = mapPackageSchema.parse(
    JSON.parse(files.get("map.json")!.toString()),
  );
  if (map.provenance.native_source && map.economy) {
    for (const e of modules)
      for (const [p, b] of await readFiles(root, e)) {
        if (!p.startsWith("data/map/mapdata_")) continue;
        const input = JSON.parse(b.toString());
        if (
          input.source !==
          "game files: maps/" + map.provenance.native_source.map_sha1 + ".vpk"
        )
          throw Error("Supplement does not match native map");
        return {
          source: e.source,
          hash: sha256(b),
          geometry: publicGeometry(input.data).geometry,
        };
      }
    return;
  }
  const native = !!map.provenance.native_source;
  if (native) {
    const root = files.get(
      "source/entities/maps/dota/entities/default_ents.vents",
    );
    if (root) map.lanePaths = lanePaths(root.toString());
  }
  const record = (path: string, b: Buffer) => {
    if (files.has("source/" + path)) throw Error("Duplicate source: " + path);
    files.set("source/" + path, b);
    map.provenance.files.push({ path, sha256: sha256(b) });
    map.provenance.source_path.push(path);
  };
  for (const e of modules) {
    const data = await readFiles(root, e);
    for (const [path, b] of data) {
      record("community/" + e.source + "/" + path, b);
      if (
        !native &&
        !files.has("source/" + publicNavPath) &&
        e.kind === "navigation"
      )
        record(publicNavPath, publicNavigation(b));
      if (
        !native &&
        !files.has("source/" + publicHeightPath) &&
        e.kind === "elevation"
      )
        record(publicHeightPath, await decodeHeight(b));
    }
  }
  const raw =
    [...files].find(
      ([p]) =>
        /\/data\/map\/mapdata_.*json$/.test(p) && p.includes("community/"),
    ) ??
    [...files].find(
      ([p]) =>
        p.startsWith("source/data/map/mapdata_") ||
        p.startsWith("source/render/data/map/mapdata_"),
    );
  if (raw) {
    const input = JSON.parse(raw[1].toString());
    if (input.data.path_corner) {
      if (
        input.source !==
        "game files: maps/" + map.provenance.public_source?.map_sha1 + ".vpk"
      )
        throw Error("Path layer identity mismatch");
      if (!native && raw[0].includes("community/")) {
        const ref = map.provenance.public_source!;
        const path = raw[0].split("/").slice(-3).join("/");
        const parsed = parseSloppyMap(
          input,
          ref.revision ?? ref.patch,
          ref.map_sha1,
          ref.steam_manifest,
          path,
        );
        map.points = parsed.points.map((p) => ({
          ...p,
          sourcePath: raw[0].slice(7),
        }));
        map.zones = parsed.zones;
        map.coverage.unknownClasses = parsed.unknownClasses;
      }
      const { lanes, geometry } = publicGeometry(input.data);
      if (!native) map.lanePaths = lanes;
      map.geometry = geometry;
      map.coverage.skippedEntities = 0;
    }
  }
  const roster = modules.find((m) => m.kind === "economy");
  const paths = [
    "scripts/creep_pull_timings.txt",
    "scripts/npc/npc_abilities.txt",
    "scripts/npc/npc_units.txt",
  ];
  if (roster) paths.push("resource/localization/abilities_schinese.txt");
  let source: Map<string, Buffer> | undefined;
  for (const vpk of pinnedVpkRoots(commit)) {
    try {
      source = await gitFiles(vpk, commit, paths);
      break;
    } catch {
      continue;
    }
  }
  if (!source) throw Error("Missing map source files at " + commit);
  if (source) {
    const timings = campTimings(map, source.get(paths[0])!.toString("utf8"));
    if (new Set(timings.map((t) => t.name)).size !== timings.length)
      throw Error("Ambiguous camp timing");
    if (roster) {
      const data = await readFiles(root, roster);
      map.economy = publicEconomy(
        map,
        roster.client,
        source,
        JSON.parse(data.get("data/rules/camp_table.json")!.toString()),
        JSON.parse(data.get("data/rules/camp_names.json")!.toString()),
      );
    } else map.timings = timings;
    for (const [name, data] of source) record("economy/" + name, data);
    record("economy/source.json", Buffer.from(canonical({ commit, paths })));
  }
  const nav = files.get("source/" + publicNavPath),
    height = files.get("source/" + publicHeightPath);
  if (!native && !map.rasterLayers.length && nav && height)
    for (const [p, b] of await renderTerrain(map, nav, height)) files.set(p, b);
  if (modules.length || native) {
    map.provenance.importer_version += "+community/1";
    files.set("map.json", Buffer.from(canonical(map)));
  }
}
// Build only from locked baseline objects and verified supplements. A failed
// preparation never changes the selected projection or the database lease.
export async function project(
  root: string,
  m: Manifest,
  base: Catalog,
  locked: SnapshotManifest,
) {
  await verifyModules(root, m, base);
  const origin = process.env.DOTA_MAP_COLLECTION_PATH;
  if (
    !origin ||
    !locked.map?.collection ||
    mapDigest(await inspectMaps()) !== mapDigest(locked.map)
  )
    throw Error(
      "Current maps differ from snapshot. Preserve local edits before selecting a projection.",
    );
  const get = async (path: string) => {
    const f = locked.map!.files.find((f) => f.path === path);
    if (!f) throw Error("Missing baseline file: " + path);
    return verifiedFile(blobPath(repositoryRoot(), f.sha256), f);
  };
  const index = JSON.parse((await get("versions.json")).toString()) as Awaited<
    ReturnType<typeof readCollection>
  >;
  const view = digest({ model: 4, m });
  const output = resolve(root, "views", view);
  const overlays: Record<string, Awaited<ReturnType<typeof appendLayers>>> = {};
  const icons: Record<string, Entry["files"]> = {};
  for (const row of base.summaries) {
    const items = Object.values(m.modules).filter(
      (e) => e.client === row.client,
    );
    const icon = items.find((e) => e.kind === "icons" && e.origin === "valve");
    if (icon && row.imageVersion) icons[row.imageVersion] = icon.files;
    const native = items.find((e) => e.origin === "local-map");
    const source = items.find((e) => e.kind === "map" && e.origin === "sloppy");
    const layers = items
      .filter((e) => e.origin === "sloppy" && e.kind !== "map")
      .sort((a, b) => a.kind.localeCompare(b.kind, "en"));
    if (!native && !source && !layers.length) continue;
    let v = index.versions.find((v) => v.patch === row.patch);
    const spec = pin(row.patch);
    let files = new Map<string, Buffer>();
    if (native) files = await readFiles(root, native);
    else if (v) {
      for (const f of locked.map.files)
        if (f.path.startsWith(v.path + "/"))
          files.set(f.path.slice(v.path.length + 1), await get(f.path));
    } else if (source && spec) {
      const data = await readFiles(root, source);
      const pkg = await publicPackage(
        spec.commit,
        spec.revision,
        data,
        spec.importedAt!,
      );
      files.set("map.json", Buffer.from(canonical(pkg)));
      files.set(
        "overview.webp",
        data.get("icons/maps/map_" + spec.revision + ".webp")!,
      );
      for (const [p, b] of data) files.set("source/" + p, b);
    } else throw Error("Missing map dependency: " + row.patch);
    const overlay = await appendLayers(files, layers, root, row.commit);
    if (!v) {
      const id = spec?.revision ?? row.patch;
      v = {
        id,
        patch: row.patch,
        path: "versions/" + id,
        revision: "",
        clientVersion: null,
      };
      index.versions.push(v);
    }
    v.revision = sha256(files.get("map.json")!);
    if (overlay) overlays[v.revision] = overlay;
    v.clientVersion = native ? row.client : v.clientVersion;
    for (const [p, b] of files) await putFile(resolve(output, v.path, p), b);
  }
  for (const v of index.versions) {
    for (const f of locked.map.files)
      if (
        f.path.startsWith(v.path + "/") &&
        !Object.values(m.modules).some(
          (e) =>
            e.patch === v.patch && ["sloppy", "local-map"].includes(e.origin),
        )
      )
        await putFile(resolve(output, f.path), await get(f.path));
  }
  index.versions.sort((a, b) => a.id.localeCompare(b.id, "en"));
  const path = resolve(output, "versions.json");
  const identity = await putFile(path, canonical(index) + "\n");
  const coverage: Record<string, Record<string, number>> = {};
  for (const v of index.versions) {
    const pkg = await loadMapPackage(path, undefined, v.id);
    if (!pkg) throw Error("Incomplete projection");
    const map = pkg.map,
      geometry = map.geometry ?? overlays[v.revision]?.geometry;
    coverage[v.patch] = {
      map: map.points.length,
      regions: geometry?.regions.length ?? 0,
      curves: geometry?.curves.length ?? 0,
      lanes: map.lanePaths.length,
      navigation: Number(map.rasterLayers.some((l) => l.id === "navigation")),
      elevation: Number(map.coverage.elevation),
      native: Number(!!map.provenance.native_source),
      economy: map.economy?.camps.length ?? 0,
      groups: map.economy?.groups.length ?? 0,
      timings: (map.economy?.camps ?? map.timings ?? []).filter((t) => t.stack)
        .length,
    };
    await readRoutingData(pkg.root, pkg.map);
    await readVisionScene(pkg.root);
    for (const f of [
      ...pkg.map.provenance.files.map((f) => ({
        ...f,
        file: "source/" + f.path,
      })),
      pkg.map.image,
      ...pkg.map.rasterLayers,
    ]) {
      if (sha256(await readFile(resolve(pkg.root, f.file))) !== f.sha256)
        throw Error("Damaged projection: " + f.file);
    }
  }
  const selection = {
    snapshot: m.snapshot,
    content: digest(m),
    coverage,
    overlays,
    index: identity.sha256,
    view,
    base: sha256(await readFile(origin)),
    icons,
  };
  await atomicJson(resolve(root, "preview.json"), selection);
  return {
    view: selection.view,
    coverage,
    versions: index.versions.map((v) => v.id),
  };
}
