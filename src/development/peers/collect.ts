import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { assertOutboundNetworkAllowed } from "@/config/network-policy";
import { insideFile } from "@/importers/dota-map/files";
import { loadMapPackage } from "@/server/map/packages";
import { publicPaths } from "@/importers/dota-map/public-package";
import { prepareItemAssets } from "@/importers/valve-assets/item-assets";
import { getItemOverview } from "@/server/repositories/items";
import {
  assertPublishableText,
  assertRelativeFile,
  digest,
  sha256,
} from "../data-sync/protocol";
import { blobPath } from "../data-sync/files";
import { pin, type capabilities, type catalogModules } from "./catalog";
import { type Modules, type Entry, type Kind, sorted, keyOf } from "./protocol";
import { add, blob } from "./storage";

export type Catalog = Awaited<ReturnType<typeof catalogModules>>;
export type Options = {
  offline?: boolean;
  cache?: string;
  nativeMap?: string;
  client?: string;
  assets?: string;
};
export const category = (path: string, revision: string): Kind =>
  path.startsWith("data/rules/")
    ? "economy"
    : /^data\/map\/mapdata_741[ef]\.json$/.test(path)
      ? "regions"
      : publicPaths(revision).includes(path)
        ? "map"
        : path.endsWith(".gnv.gz")
          ? "navigation"
          : path.startsWith("data/map/heights_")
            ? "elevation"
            : "regions";
export function supplement(
  entry: Entry,
  origin: Entry["origin"],
  files: Entry["files"],
  count: number,
  needs: Entry["needs"] = [],
): Entry {
  sorted(files);
  return { ...entry, origin, files, count, needs, evidence: digest(files) };
}
async function readPublic(
  root: string,
  options: Options,
  path: string,
  hash: string,
  source: string,
) {
  let bytes: Buffer;
  if (existsSync(blobPath(root, hash)))
    bytes = await readFile(blobPath(root, hash));
  else if (options.cache && existsSync(resolve(options.cache, path)))
    bytes = await readFile(await insideFile(options.cache, path));
  else {
    if (options.offline) return null;
    const url =
      "https://raw.githubusercontent.com/sikleq/Sloppy/" + source + "/" + path;
    assertOutboundNetworkAllowed(url, "peer public maps");
    const r = await fetch(url, {
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    });
    if (!r.ok) throw Error(path + ": " + r.status);
    bytes = Buffer.from(await r.arrayBuffer());
  }
  if (sha256(bytes) !== hash)
    throw Error("Public source checksum mismatch: " + path);
  return add(root, path, bytes);
}
export async function collect(
  root: string,
  base: Catalog,
  prev: Modules,
  caps: Awaited<ReturnType<typeof capabilities>>,
  options: Options,
) {
  const modules = { ...base.modules };
  const failures: string[] = [];
  for (const e of Object.values(prev))
    if (
      e.origin !== "catalog" ||
      (e.kind === "icons" &&
        (options.offline || (options.client && e.client !== options.client)))
    )
      modules[keyOf(e)] = e;
  if (
    options.client &&
    !base.summaries.some((v) => v.client === options.client)
  )
    throw Error("Unknown client");
  for (const row of base.summaries) {
    const { client, patch } = row;
    if (options.client && options.client !== client) continue;
    const spec = pin(patch);
    const get = (kind: Kind) => modules[client + "/" + kind];
    if (spec) {
      for (const kind of [
        "map",
        "navigation",
        "elevation",
        "regions",
        "economy",
      ] as const) {
        const e = get(kind);
        if (
          (e.origin === "catalog" && e.count && kind !== "regions") ||
          (!get("map").count && kind !== "map")
        )
          continue;
        const paths = Object.entries(spec.files).filter(
          ([path]) => category(path, spec.revision) === kind,
        );
        if (
          !paths.length ||
          (paths.length === e.files.length &&
            paths.every(([path, hash]) =>
              e.files.some((f) => f.path === path && f.sha256 === hash),
            ))
        )
          continue;
        const files = [];
        for (const [path, hash] of paths) {
          try {
            const f = await readPublic(root, options, path, hash, spec.commit);
            if (f) files.push(f);
            else failures.push("Offline input unavailable: " + path);
          } catch (error) {
            failures.push(String(error));
          }
        }
        if (files.length === paths.length)
          modules[keyOf(e)] = {
            ...supplement(e, "sloppy", files, files.length),
            source: spec.commit,
          };
      }
    }
    const native = get("native");
    if (options.nativeMap) {
      const pkg = await loadMapPackage(undefined, resolve(options.nativeMap));
      const info = pkg?.map.provenance.native_source;
      if (
        !pkg ||
        !info ||
        pkg.map.provenance.client_version !== client ||
        info.source_revision !== native.revision ||
        info.map_sha1 !== native.mapSha1 ||
        pkg.map.provenance.public_source?.patch !== patch
      )
        throw Error("Native input does not match catalog and terrain");
      const files = [];
      for (const path of [
        "map.json",
        pkg.map.image.file,
        ...pkg.map.rasterLayers.map((l) => l.file),
        ...pkg.map.provenance.files.map((f) => "source/" + f.path),
      ]) {
        assertRelativeFile(path);
        const data = await readFile(await insideFile(pkg.root, path));
        if (/\.(json|txt|vents|inf)$/i.test(path))
          assertPublishableText(data.toString("utf8"), path);
        files.push(await add(root, path, data));
      }
      modules[keyOf(native)] = supplement(native, "local-map", files, 1);
    }
    const icons = get("icons");
    const canReadNative =
      caps.extracted?.clientVersion === client &&
      caps.extracted.sourceRevision === icons.revision;
    if (icons.needs.length && (!options.offline || canReadNative)) {
      const { snapshot } = await getItemOverview(row.id, false);
      if (!snapshot) continue;
      const pending = icons.needs.map((n) => n.reason);
      const wanted = snapshot.items.filter((i) =>
        pending.includes(i.internalName),
      );
      if (!wanted.length) continue;
      try {
        const ready = await prepareItemAssets(
          wanted,
          row.commit,
          true,
          canReadNative
            ? {
                root: options.assets ?? process.env.DOTA_VALVE_ASSET_PATH!,
                clientVersion: client,
                sourceRevision: icons.revision,
              }
            : undefined,
          !!options.offline,
        );
        const files = [...icons.files];
        for (const binding of ready.bindings) {
          for (const v of binding.asset.variants)
            files.push(await add(root, binding.key + "/" + v.lodKey, v.bytes));
          const {
            source_sha256,
            source_repository,
            client_version,
            source_revision,
            native_vpk_sha256,
          } = binding.provenance;
          files.push(
            await add(
              root,
              binding.key + "/source.json",
              Buffer.from(
                JSON.stringify({
                  source_sha256,
                  source_repository,
                  client_version,
                  source_revision,
                  native_vpk_sha256,
                }),
              ),
            ),
          );
        }
        modules[keyOf(icons)] = supplement(
          icons,
          "valve",
          files,
          icons.count + ready.bindings.length,
          icons.needs.filter(
            (n) => !ready.bindings.some((b) => b.key === n.reason),
          ),
        );
      } catch (e) {
        if (
          e instanceof Error &&
          e.message.startsWith("Missing native item images:")
        ) {
          if (!options.offline)
            modules[keyOf(icons)] = {
              ...icons,
              needs: icons.needs.map((n) => ({
                ...n,
                capability: "game-images",
              })),
            };
        } else failures.push(String(e));
      }
    }
  }
  return { modules, failures };
}
export async function readFiles(root: string, entry: Entry) {
  const data = new Map<string, Buffer>();
  for (const f of entry.files) data.set(f.path, await blob(root, f));
  return data;
}
