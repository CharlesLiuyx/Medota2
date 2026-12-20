import { arrayContentBytes } from "./projection-size";
import {
  betweenBatches,
  runChangeBatches,
  yieldToPage,
} from "./change-priority";
import "server-only";
import { cache } from "react";
import {
  compareEntityVersionBatches,
  ENTITY_DIFF_VERSION,
  type EntityVersionDiff,
  type EntityKind,
  type EntityVersionSnapshot,
  type SourceEvidence,
} from "@/domain/entity-version-diff";
import { getWebDatabase } from "@/server/db/client";
import { getCatalogMeta } from "@/server/repositories/heroes";
import { readUnitSnapshot } from "@/server/repositories/units";
import { readMapPackage } from "@/server/map/collection";
import { getReleaseIndex } from "./releases";
import { canonicalJsonSha256 } from "@/lib/hash";
import { ResourceCache } from "@/lib/resource-cache";
import { verifiedResourceScope } from "./resource-scope";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";
import { UNIT_ADAPTER_VERSION } from "@/importers/dota-vpk/unit-adapter";

import {
  CATALOG_PROJECTION,
  group,
  omit,
  populateCatalogVersion,
} from "@/server/catalog-version-snapshot";

async function snapshotBytes(snapshot: EntityVersionSnapshot) {
  const groups = { ...snapshot.groups };
  let bytes = 0;
  for (const [kind, group] of Object.entries(snapshot.groups)) {
    groups[kind as EntityKind] = { ...group, entities: [] };
    bytes += await arrayContentBytes(group.entities, betweenBatches);
  }
  return bytes + Buffer.byteLength(JSON.stringify({ ...snapshot, groups }));
}

function createVersionCache() {
  return {
    endpoints: new ResourceCache<{
      snapshot: EntityVersionSnapshot;
      bytes: number;
    }>({
      sizeOf: ({ bytes }) => bytes,
      entries: 6,
      bytes: 96 * 1024 * 1024,
    }),
    comparisons: new ResourceCache<{ diff: EntityVersionDiff; bytes: number }>({
      sizeOf: ({ bytes }) => bytes,
      entries: 6,
      bytes: 48 * 1024 * 1024,
    }),
    identities: new WeakMap<EntityVersionSnapshot, string>(),
    transient: new WeakSet<EntityVersionSnapshot>(),
    diffIdentities: new WeakMap<EntityVersionDiff, string>(),
  };
}
// The RSC page and its evidence route have separate module instances in a
// production worker. Keep a single budget there and invalidate on dev reload.
const runtime = globalThis as typeof globalThis & {
  medota2EntityVersions?: ReturnType<typeof createVersionCache>;
};
const { endpoints, comparisons, identities, transient, diffIdentities } =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2EntityVersions ??= createVersionCache())
    : createVersionCache();
export const entityDiffResourceId = (diff: EntityVersionDiff) =>
  diffIdentities.get(diff)!;

export const readEntityVersion = cache(async function readEntityVersion(
  id: string,
): Promise<EntityVersionSnapshot> {
  // Mutable release admission and asset heads are resolved before the content cache.
  const release = (await getReleaseIndex()).releases.find((r) => r.id === id);
  if (!release) throw new Error("版本未收录或未获准浏览。");
  const meta = release.catalogId
    ? await getCatalogMeta(release.catalogId)
    : null;
  if (release.catalogId && !meta) throw new Error("版本未收录或未获准浏览。");
  await yieldToPage();
  const [scope, units, pkg] = await Promise.all([
    meta ? verifiedResourceScope() : Promise.resolve("map-only"),
    meta ? readUnitSnapshot(meta, yieldToPage) : Promise.resolve(null),
    release.mapId ? readMapPackage(release.mapId) : Promise.resolve(null),
  ]);
  if (release.mapId && !pkg) throw new Error("所选地图包不可用。");
  const key = JSON.stringify([
    scope,
    id,
    meta?.datasetVersionId,
    meta?.assetDatasetVersionId,
    meta?.sourceCommit,
    meta?.importerVersion,
    meta?.schemaVersion,
    pkg?.root,
    pkg?.revision,
    CATALOG_PROJECTION,
    UNIT_ADAPTER_VERSION,
    units ? (units.provenance as { files: unknown }).files : null,
  ]);
  const { snapshot } = await endpoints.get(key, async () => {
    await yieldToPage();
    const snapshot = await buildEntityVersion(id, meta, units, pkg);
    return { snapshot, bytes: await snapshotBytes(snapshot) };
  });
  identities.set(snapshot, key);
  if (meta && !units) {
    endpoints.delete(key);
    transient.add(snapshot);
  }
  return snapshot;
});
async function buildEntityVersion(
  id: string,
  meta: ActiveDatasetMeta | null,
  units: Awaited<ReturnType<typeof readUnitSnapshot>>,
  pkg: Awaited<ReturnType<typeof readMapPackage>>,
): Promise<EntityVersionSnapshot> {
  const snapshot: EntityVersionSnapshot = {
    version: id,
    implementation: { projection: CATALOG_PROJECTION },
    groups: {},
  };
  if (meta) {
    const db = await getWebDatabase();
    await db.readSnapshot((reader) =>
      populateCatalogVersion(
        {
          async query(text, values) {
            await yieldToPage();
            return reader.query(text, values);
          },
        },
        snapshot,
        meta,
        units,
        betweenBatches,
      ),
    );
  }
  if (pkg) {
    const p = pkg.map.provenance;
    await yieldToPage();
    snapshot.implementation.mapImporter = p.importer_version;
    snapshot.implementation.mapSchema = p.schema_version;
    const sources: SourceEvidence[] = p.source_path.map((path) => ({
      repository: p.source_repository,
      commit: p.source_commit,
      path,
      line: null,
      sha256: p.files.find((f) => f.path === path)?.sha256 ?? null,
      clientVersion: p.client_version,
    }));
    const counts = new Map<string, number>();
    for (const point of pkg.map.points) {
      const name = point.properties.targetname || point.properties.volumename;
      if (name)
        counts.set(
          `${point.sourceClass}:${name}`,
          (counts.get(`${point.sourceClass}:${name}`) ?? 0) + 1,
        );
    }
    snapshot.groups.map_object = group(
      "map-targetname-v1",
      pkg.map.points.flatMap((point) => {
        const name = point.properties.targetname || point.properties.volumename;
        const key = `${point.sourceClass}:${name}`;
        if (!name || counts.get(key) !== 1) return [];
        return [
          {
            key,
            fields: omit(point as unknown as Record<string, unknown>, [
              "id",
              "sourcePath",
            ]),
            sources: sources.map((s) => ({ ...s, path: point.sourcePath })),
          },
        ];
      }),
      "仅匹配唯一类名＋来源targetname/volumename；匿名、重复及跨来源身份待核对，不能据此判定增删。",
    );
    snapshot.groups.map_region = {
      status: "unavailable",
      reason: "当前区域ID依赖提取顺序，跨版本稳定身份未核验。",
      identityScheme: "map-region-pending",
      entities: [],
    };
    // Keep unsupported map structure observable without inventing instance identity.
    const rawMap = {
      points: pkg.map.points,
      zones: pkg.map.zones,
      bounds: pkg.map.bounds,
    };
    const mapRecord = {
      key: "map:raw-structure",
      fields: { sha256: canonicalJsonSha256(rawMap), ...rawMap },
      sources,
      review: "地图原始点位与区域变化保留，实例对应关系待核对。",
    };
    const structures = snapshot.groups.source_structure?.entities ?? [];
    snapshot.groups.source_structure = group("catalog-occurrence-v1", [
      ...structures,
      mapRecord,
    ]);
    if (pkg.map.economy) {
      const e = pkg.map.economy;
      snapshot.implementation.economyRules = e.rulesVersion;
      const mechanisms = snapshot.groups.mechanism?.entities ?? [];
      snapshot.groups.mechanism = group(
        "ability-modifier-v1",
        [
          ...mechanisms,
          {
            key: "map:economy-upgrades",
            fields: {
              neutralUpgrade: e.neutralUpgrade,
              laneUpgrade: e.laneUpgrade ?? null,
            },
            sources: e.sources.map((s) => ({
              repository: s.url,
              commit: null,
              path: s.label,
              line: null,
              sha256: null,
              clientVersion: e.clientVersion,
            })),
          },
        ],
        "仅覆盖已解析技能修饰条件和地图经济成长规则，完整引擎机制未建模。",
      );
    }
  }
  if (snapshot.groups.source_structure) {
    snapshot.groups.source_structure.status = "partial";
    snapshot.groups.source_structure.reason =
      "原始结构范围随Catalog／地图覆盖变化；缺少一侧来源不能判作删除。";
  }
  return snapshot;
}
export async function getEntityVersionDiff(from: string, to: string) {
  const snapshots = await Promise.all([
    readEntityVersion(from),
    readEntityVersion(to),
  ]);
  const resourceId = canonicalJsonSha256([
    ENTITY_DIFF_VERSION,
    identities.get(snapshots[0]),
    identities.get(snapshots[1]),
  ]);
  const load = async () => {
    await yieldToPage();
    const diff = await runChangeBatches(
      compareEntityVersionBatches(snapshots[0], snapshots[1]),
    );
    const header = { ...diff, changes: [], unresolved: [] };
    const bytes =
      Buffer.byteLength(JSON.stringify(header)) +
      (await arrayContentBytes(diff.changes, betweenBatches)) +
      (await arrayContentBytes(diff.unresolved, betweenBatches));
    return { diff, bytes };
  };
  const { diff } = snapshots.some((snapshot) => transient.has(snapshot))
    ? await load()
    : await comparisons.get(resourceId, load);
  diffIdentities.set(diff, resourceId);
  return diff;
}
