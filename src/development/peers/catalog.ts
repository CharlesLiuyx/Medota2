import { getWebDatabase } from "@/server/db/client";
import { visibleCatalogs } from "@/server/catalog-visibility";
import { getGameplayVersion } from "@/server/services/gameplay-version";
import { getItemOverview } from "@/server/repositories/items";
import { readUnitSnapshot } from "@/server/repositories/units";
import { itemCoverage } from "@/importers/dota-vpk/item-coverage";
import { digest, type SnapshotManifest } from "../data-sync/protocol";
import { loadMapPackage, readCollection } from "@/server/map/packages";
import { type Kind, type Entry, type Modules, keyOf } from "./protocol";
import layers from "@/data/map/public-layers.v1.json";
import { parseSteamInf } from "@/importers/dota-vpk/steam";
import { dirname, resolve } from "node:path";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { getNetworkPolicy } from "@/config/network-policy";
import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import { readValveAssetExtractionManifest } from "@/importers/valve-assets/extraction-manifest";

export function pin(patch: string) {
  const entry = (
    layers.patches as Record<
      string,
      {
        revision: string;
        mapSha1: string;
        importedAt?: string;
        files: Record<string, string>;
      }
    >
  )[patch];
  return entry ? { ...entry, commit: layers.commit } : null;
}
export async function capabilities() {
  const vpk = process.env.DOTA_VPK_PATH,
    cli = process.env.SOURCE2VIEWER_CLI_PATH,
    assets = process.env.DOTA_VALVE_ASSET_PATH;
  const file = async (p?: string) =>
    !!p &&
    (await stat(p)
      .then((s) => s.isFile() && s.size > 0)
      .catch(() => false));
  let game = null,
    extracted = null;
  if (vpk && (await file(vpk)) && (await file(cli))) {
    const dir = dirname(vpk);
    game = {
      ...parseSteamInf(await readFile(resolve(dir, "steam.inf"), "utf8")),
      map: await file(resolve(dir, "maps/dota.vpk")),
    };
  }
  if (assets && existsSync(assets)) {
    const m = await readValveAssetExtractionManifest(assets);
    if (m?.sourceRevision && m.steamSha256)
      extracted = {
        clientVersion: m.clientVersion,
        sourceRevision: m.sourceRevision,
      };
  }
  return {
    system: process.platform,
    networkAllowed: getNetworkPolicy() === "normal",
    game,
    extracted,
  };
}
export function actionable(
  entry: Entry,
  n: Entry["needs"][number],
  caps: Awaited<ReturnType<typeof capabilities>>,
  offline = false,
) {
  const matches = (g: typeof caps.extracted) =>
    g?.clientVersion === entry.client && g.sourceRevision === entry.revision;
  switch (n.capability) {
    case "game-map":
      return matches(caps.game) && !!caps.game?.map;
    case "game-images":
      return matches(caps.extracted) || matches(caps.game);
    case "public-images":
      return (
        (!offline && caps.networkAllowed) ||
        matches(caps.extracted) ||
        matches(caps.game)
      );
    case "public-map":
      return !offline && caps.networkAllowed && !!pin(entry.patch);
    case "vpk-source":
      return pinnedVpkRoots(entry.commit).some((p) => existsSync(p));
    default:
      return false;
  }
}
export async function catalogModules(locked: SnapshotManifest) {
  const db = await getWebDatabase();
  const modules: Modules = {};
  const index = process.env.DOTA_MAP_COLLECTION_PATH;
  const maps = index ? await readCollection(index) : null;
  const rows = await db.query<{
    id: string;
    commit: string;
    client: string;
    revision: string;
    heroes: number;
    abilities: number;
    facets: number;
    images: number;
    unitImages: number;
  }>(
    visibleCatalogs(db.identity.environment) +
      `SELECT v.id,v.commit,v.client,s.source_revision revision,
 (SELECT count(*)::int FROM heroes WHERE dataset_version_id=v.id) heroes,
 (SELECT count(*)::int FROM abilities WHERE dataset_version_id=v.id) abilities,
 (SELECT count(*)::int FROM facets WHERE dataset_version_id=v.id) facets,
 (SELECT count(*)::int FROM asset_dataset_heads h JOIN entity_asset_bindings b ON b.asset_dataset_version_id=h.asset_dataset_version_id WHERE h.catalog_dataset_version_id=v.id) images,
 (SELECT count(*)::int FROM unit_asset_heads h JOIN unit_asset_bindings b ON b.dataset_version_id=h.dataset_version_id WHERE h.catalog_dataset_version_id=v.id) "unitImages"
 FROM visible_catalogs v JOIN source_snapshots s ON s.id=v.source_snapshot_id ORDER BY v.client`,
  );
  if (!rows.rows.length) throw Error("No visible catalogs");
  const summaries = [];
  for (const row of rows.rows) {
    const { id, commit, client, revision } = row;
    const patch = await getGameplayVersion(id, commit);
    if (!patch) throw Error("Missing verified gameplay patch: " + client);
    if (modules[client + "/heroes"])
      throw Error("Ambiguous catalog for client " + client);
    const source = locked.sources.find((s) => s.commit === commit);
    const { meta, snapshot, imageVersion, missingIcons } =
      await getItemOverview(id, false);
    const units = meta && (await readUnitSnapshot(meta));
    const coverage = snapshot && meta ? itemCoverage(snapshot, meta) : null;
    const set = (
      kind: Kind,
      count: number,
      needs: Entry["needs"] = [],
      evidence: unknown = count,
      mapSha1?: string,
    ) => {
      const e: Entry = {
        client,
        commit,
        patch,
        revision,
        kind,
        count,
        origin: "catalog",
        files: [],
        evidence: digest({ id, commit, kind, evidence }),
        needs,
        ...(mapSha1 ? { mapSha1 } : {}),
      };
      modules[keyOf(e)] = e;
    };
    for (const k of ["heroes", "abilities", "facets"] as const)
      set(
        k,
        row[k],
        source && row[k]
          ? []
          : [{ capability: "snapshot", reason: "catalog-source" }],
        {
          count: row[k],
          table: locked.tables.find((t) => t.name === k)?.chunks,
        },
      );
    const unitCount = units?.units.length ?? 0;
    set(
      "units",
      unitCount,
      !unitCount
        ? [{ capability: "vpk-source", reason: "units" }]
        : row.unitImages !== unitCount
          ? [{ capability: "public-images", reason: "unit-images" }]
          : [],
      {
        units: units?.units.map((u) => u.internalName),
        images: row.unitImages,
      },
    );
    const needs: Entry["needs"] = [];
    if (!coverage) needs.push({ capability: "vpk-source", reason: "items" });
    else {
      for (const [name, value] of Object.entries(coverage.missing))
        if (Array.isArray(value) ? value.length : value)
          needs.push({
            capability: name === "neutralPool" ? "vpk-source" : "review",
            reason: name.toLowerCase(),
          });
      if (!coverage.popularItemsAvailable)
        needs.push({ capability: "vpk-source", reason: "popular-items" });
      if (!coverage.inventoryEnabled)
        needs.push({ capability: "review", reason: "rules" });
    }
    set("items", coverage?.definitions ?? 0, needs, coverage);
    set(
      "images",
      row.images,
      row.images === row.heroes + row.abilities
        ? []
        : [{ capability: "public-images", reason: "catalog-images" }],
    );
    const missing = imageVersion
      ? missingIcons
      : (snapshot?.items.map((i) => i.internalName) ?? []);
    set(
      "icons",
      (coverage?.definitions ?? 0) - missing.length,
      missing.map((reason) => ({ capability: "public-images", reason })),
      { imageVersion, missing },
    );
    const matches = maps?.versions.filter((v) => v.patch === patch) ?? [];
    if (matches.length > 1) throw Error("Ambiguous map " + patch);
    const pkg = matches.length
      ? await loadMapPackage(index, undefined, matches[0].id)
      : null;
    const m = pkg?.map,
      p = pin(patch);
    const sha = m?.provenance.public_source?.map_sha1 ?? p?.mapSha1;
    if (
      (m?.provenance.client_version &&
        m.provenance.client_version !== client) ||
      (p && p.mapSha1 !== sha)
    )
      throw Error("Map identity mismatch " + client);
    for (const [kind, count, cap] of [
      ["map", m?.points.length, "public-map"],
      [
        "navigation",
        m?.rasterLayers.filter((l) => l.id === "navigation").length,
        "public-map",
      ],
      [
        "elevation",
        m?.rasterLayers.filter((l) => l.id === "height").length,
        "public-map",
      ],
      ["regions", m?.zones.length, "public-map"],
      ["lanes", m?.lanePaths.length, "game-map"],
      ["economy", m?.economy?.camps.length, "review"],
      ["native", m?.provenance.native_source ? 1 : 0, "game-map"],
    ] as const) {
      set(
        kind,
        count ?? 0,
        count
          ? []
          : [
              {
                capability: cap === "public-map" && !p ? "review" : cap,
                reason: kind,
              },
            ],
        { revision: pkg?.revision ?? null, count: count ?? 0 },
        sha,
      );
    }
    summaries.push({
      client,
      id,
      patch,
      commit,
      imageVersion,
      locked: !!source,
      coverage,
      missing,
      unitCount,
    });
  }
  return { modules, summaries };
}
