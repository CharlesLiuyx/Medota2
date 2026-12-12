import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadLocalEnv } from "@/config/env";
import { peerPreview } from "@/config/peer-preview";
import { getStgDataSource, stgEnvironment } from "@/development/stg";
import { acquireLock } from "@/development/runtime";
import { atomicJson, putFile } from "@/development/data-sync/files";
import { mapPackageSchema } from "@/domain/map/schema";
import { parseEntityDump } from "@/importers/dota-map/adapter";
import {
  argument,
  checkedFile,
  insideFile,
  sha256,
} from "@/importers/dota-map/files";
import { auxiliaryPoints, sameSteamInf } from "@/importers/dota-map/native";
import { lanePaths, publicEconomy } from "@/importers/dota-map/economy";
import { loadMapPackage, readCollection } from "@/server/map/packages";
import { readRoutingData } from "@/server/map/navigation";
import { readVisionScene } from "@/server/map/vision";
import { mapDisplayIcons } from "@/server/map/package-icons";
import { getWebDatabase } from "@/server/db/client";

// A local, independently versioned map for the existing 7.42a release.
// Never add its objects to a Catalog client's modules or publish manifest.
async function prepare() {
  const preview = await peerPreview();
  if (!preview) throw Error("Activate the public map preview first");
  const source = resolve(argument(process.argv, "source"));
  const id = "7.42a-v3";
  const original = await loadMapPackage(preview.collection, undefined, id);
  const input = await loadMapPackage(
    undefined,
    resolve(argument(process.argv, "native")),
  );
  if (!original || !input) throw Error("Missing 7.42a input");
  const { map } = input;
  const provenance = map.provenance,
    native = provenance.native_source;
  const commit = "92c77d01469e87cec6563e049379a074c6e9cd8f";
  if (
    provenance.client_version !== "7029" ||
    native?.source_revision !== "11336523" ||
    native.map_sha1 !== "a27d1c91d239697784110b09891d354fb764bfd2" ||
    native.map_sha256 !==
      "5676956ce31bae0a6041dd3fc85cc43d2120e077933c77e047fd888e5223f63c" ||
    original.map.provenance.public_source?.map_sha1 !== native.map_sha1 ||
    original.map.economy?.clientVersion !== "7028" ||
    original.map.economy.rosterBuild !== 6999 ||
    original.map.provenance.source_commit !==
      provenance.render_source?.commit ||
    !original.map.geometry ||
    map.economy
  )
    throw Error("Unexpected native or public build");
  const files = new Map<string, Buffer>();
  for (const f of provenance.files) {
    if (files.has(f.path)) throw Error("Duplicate input path");
    files.set(
      f.path,
      await checkedFile(
        resolve(input.root, "source"),
        f.path,
        provenance.files,
      ),
    );
  }
  if (
    !sameSteamInf(
      files.get("steam.inf")!.toString(),
      await readFile(await insideFile(source, "steam.inf"), "utf8"),
    )
  )
    throw Error("steam.inf mismatch");
  const economy = new Map<string, Buffer>();
  const extra = (path: string, data: Buffer) => {
    if (files.has(path)) throw Error("Source collision: " + path);
    provenance.files.push({ path, sha256: sha256(data) });
    provenance.source_path.push(path);
    files.set(path, data);
  };
  for (const f of original.map.provenance.files) {
    if (/^economy\/(scripts|resource)\//.test(f.path)) {
      const path = f.path.slice("economy/".length);
      const bytes = await readFile(await insideFile(source, path));
      if (sha256(bytes) !== f.sha256)
        throw Error("Unreviewed economy input: " + path);
      economy.set(path, bytes);
      extra(f.path, bytes);
    }
  }
  if (economy.size !== 4) throw Error("Incomplete economy files");
  extra(
    "economy/source.json",
    Buffer.from(
      JSON.stringify({
        repository:
          "https://github.com/spirit-bear-productions/dota_vpk_updates",
        commit,
        client_version: "7029",
        paths: [...economy.keys()],
      }),
    ),
  );
  const rules = async (name: string) => {
    const path =
      "community/" +
      provenance.render_source!.commit +
      "/data/rules/" +
      name +
      ".json";
    const data = await checkedFile(
      resolve(original.root, "source"),
      path,
      original.map.provenance.files,
    );
    extra(path, data);
    return JSON.parse(data.toString());
  };
  const active = native.active_layers.flatMap(
    (path) => parseEntityDump(files.get(path)!.toString(), path).points,
  );
  const markers = auxiliaryPoints(original.map.points, active);
  if (markers.length !== 92 || map.points.length !== 2515)
    throw Error("Unexpected native point counts");
  map.points.push(...markers);
  map.coverage.omittedNonGameplayEntities =
    map.coverage.omittedNonGameplayEntities! - markers.length;
  for (const p of map.points) {
    // No player owns a tree, a neutral spawn volume or a river power rune.
    if (
      p.team === "unknown" &&
      [
        "ent_dota_tree",
        "npc_dota_neutral_spawner",
        "dota_item_rune_spawner_powerup",
      ].includes(p.sourceClass)
    )
      p.team = "neutral";
    if (p.z === null || p.team === "unknown")
      throw Error("Incomplete native point: " + p.id);
  }
  if (new Set(map.points.map((p) => p.id)).size !== map.points.length)
    throw Error("Duplicate point identity");
  map.geometry = original.map.geometry;
  map.lanePaths = lanePaths(
    files.get("entities/maps/dota/entities/default_ents.vents")!.toString(),
  );
  if (
    map.lanePaths.length !== 6 ||
    map.zones.length !== 28 ||
    map.zones.some((z) => z.zMin == null || z.zMax == null)
  )
    throw Error("Incomplete lanes or PHYS");
  map.economy = publicEconomy(
    map,
    "7029",
    economy,
    await rules("camp_table"),
    await rules("camp_names"),
  );
  if (
    map.economy.camps.length !== 28 ||
    map.economy.camps.some(
      (c) =>
        !c.stack ||
        !map.zones.some((z) => z.label.replace(/^\[PR#\]/, "") === c.name),
    )
  )
    throw Error("Incomplete camp coverage");
  provenance.importer_version += " + local-7029/1";
  const bytes = JSON.stringify(mapPackageSchema.parse(map)),
    revision = sha256(bytes);
  const relative = "local-maps/" + revision,
    dest = resolve(preview.root, relative);
  for (const [path, data] of files)
    await putFile(resolve(dest, "source", path), data);
  for (const asset of [map.image, ...map.rasterLayers]) {
    const data = await checkedFile(input.root, asset.file, [
      { path: asset.file, sha256: asset.sha256 },
    ]);
    await putFile(resolve(dest, asset.file), data);
  }
  await putFile(resolve(dest, "map.json"), bytes);
  const collection = await readCollection(preview.collection);
  for (const v of collection.versions) {
    if (v.id === id)
      Object.assign(v, { revision, path: relative, clientVersion: "7029" });
    else v.path = "views/" + preview.view + "/" + v.path;
  }
  const text = JSON.stringify(collection),
    index = sha256(text);
  const file = resolve(preview.root, "maps-" + index + ".json");
  await putFile(file, text);
  const pkg = await loadMapPackage(file, undefined, id);
  if (!pkg) throw Error("Local map readback failed");
  const routing = await readRoutingData(pkg.root, pkg.map);
  await readVisionScene(pkg.root);
  const icons = await mapDisplayIcons(pkg.root, pkg.map, revision);
  if (!routing.watcherRules || !routing.grid || icons.missing.length)
    throw Error(
      "Missing watcher rules, navigation or icons: " + icons.missing.join(","),
    );
  if ((await peerPreview())?.index !== preview.index)
    throw Error("Peer preview changed");
  console.log({
    index,
    revision,
    points: map.points.length,
    camps: map.economy.camps.length,
    icons: Object.keys(icons.points).length,
    watcher: routing.watcherRules,
  });
  if (process.argv.includes("--activate"))
    await atomicJson(resolve(preview.root, "local-map.json"), {
      base: preview.index,
      index,
    });
}
async function main() {
  loadLocalEnv();
  Object.assign(process.env, stgEnvironment(getStgDataSource()), {
    MEDOTA2_PROCESS_ROLE: "web",
  });
  const release = await acquireLock("data-sync");
  try {
    await prepare();
  } finally {
    await release();
    await (await getWebDatabase()).end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
