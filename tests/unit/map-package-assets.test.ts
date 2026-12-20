import { describe, expect, it, vi } from "vitest";
import { templateKey } from "@/server/map/map-template";
import { templateCampTitle } from "@/importers/dota-map/economy";
import type { MapPoint, MapPackage } from "@/domain/map/schema";
import manifest from "@/data/map/package-icons.v1.json";
import { canonicalJsonSha256 } from "@/lib/hash";
import { sha256 } from "@/importers/dota-map/files";
import { supplementUnitBindings } from "@/server/assets/map-unit-bindings";
import {
  mapPackageIcons,
  mapDisplayIcons,
  nativeHeroIconUrl,
  readMapPackageIcon,
  readMarkerAvailability,
} from "@/server/map/package-icons";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";
vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/server/db/client", () => ({
  getWebDatabase: vi.fn(async () => db),
}));

describe("reviewed v3 map artwork", () => {
  it("covers every package image and 108 mapped points without relabeling missing shrines", () => {
    const { manifestSha256, ...body } = manifest;
    expect(canonicalJsonSha256(body)).toBe(manifestSha256);
    expect(manifest.verifiedFiles).toBe(707);
    expect(new Set(manifest.assets.map((a) => a.key)).size).toBe(350);
    expect(manifest.assets.filter((a) => a.group === "hero")).toHaveLength(182);
    expect(Object.keys(manifest.points)).toHaveLength(108);
    expect(manifest.missing).toHaveLength(2);
    const keys = new Set(manifest.assets.map((a) => a.key));
    for (const key of Object.values(manifest.points))
      expect(keys.has(key)).toBe(true);
    expect(Object.values(manifest.points)).toContain("minimap_tower45");
    expect(Object.values(manifest.points)).toContain("minimap_tower90");
    expect(Object.values(manifest.points)).toContain("hud_fountain");
    expect(Object.values(manifest.points)).not.toContain("minimap_ward_obs");
    expect(
      manifest.assets.find((a) => a.key === "minimap_rune_shield")
        ?.sourceSha256,
    ).toBe("3cdf0b31a0c9f1af9764780b99ce75f6eab57388c9dc3afd8c8937f025abc9df");
    expect(
      manifest.assets.find((a) => a.key === "devilesk_ward_observer")
        ?.clientVersion,
    ).toBeNull();
  });
  it("requires the exact map and Catalog identities and rejects a mismatched HTTP hash before querying", async () => {
    expect(mapPackageIcons("6944", manifest.mapRevision)?.icons).toHaveLength(
      350,
    );
    expect(mapPackageIcons("6918", manifest.mapRevision)).toBeUndefined();
    expect(mapPackageIcons("6944", "0".repeat(64))).toBeUndefined();
    const meta = {
      datasetVersionId: manifest.catalogs[0].id,
      sourceCommit: manifest.sourceCommit,
      clientVersion: "6944",
    } as ActiveDatasetMeta;
    expect(nativeHeroIconUrl(meta, "npc_dota_hero_axe")).toContain(
      "/map/icons/minimap_heroicon_npc_dota_hero_axe?v=",
    );
    expect(
      nativeHeroIconUrl(
        { ...meta, sourceCommit: "0".repeat(40) },
        "npc_dota_hero_axe",
      ),
    ).toBeNull();
    db.query.mockClear();
    expect(
      await readMapPackageIcon("minimap_tower90", "0".repeat(64), null),
    ).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
  });
  it("supplements only missing unit images and preserves existing portraits and related icons", () => {
    const previous = [
      "portrait",
      "shared_portrait",
      "related_icon",
      "unavailable",
      "unavailable",
    ].map((resolution, i) => ({
      key: `unit${i}`,
      resolution,
      objectId: resolution === "unavailable" ? null : `old${i}`,
      provenance: { evidence: "original" },
    }));
    const icons = Object.fromEntries(
      previous.slice(0, 4).map((b) => [
        b.key,
        {
          objectId: "new",
          key: "minimap_tower90",
          sourceSha256: "a".repeat(64),
        },
      ]),
    );
    const result = supplementUnitBindings(previous, icons);
    expect(result.slice(0, 3)).toEqual(previous.slice(0, 3));
    expect(result[3]).toMatchObject({
      objectId: "new",
      resolution: "related_icon",
      provenance: { relation: "unit_minimap", client_version: "6944" },
    });
    expect(result[4]).toBe(previous[4]);
    expect(supplementUnitBindings(result, icons)).toEqual(result);
  });
});

describe("7.41f display template", () => {
  const point: MapPoint = {
    id: "different-id",
    kind: "camp",
    label: "camp",
    x: 0,
    y: 0,
    z: null,
    team: "unknown",
    sourceClass: "npc_dota_neutral_spawner",
    sourcePath: "example",
    properties: { neutralType: "1" },
  };
  const layout = { lanes: [], shops: [] };
  it("matches semantic variants, never IDs, ordering or an unknown tier", () => {
    for (const [tier, suffix] of ["", "_mid", "_big", "_ancient"].entries()) {
      for (const prop of ["neutraltype", "neutralType"])
        expect(
          templateKey(
            { ...point, properties: { [prop]: String(tier) } },
            layout,
          ),
        ).toBe("minimap_creepcamp" + suffix);
    }
    expect(
      templateKey({ ...point, properties: { neutralType: "4" } }, layout),
    ).toBeUndefined();
    expect(
      templateKey({ ...point, sourceClass: "new_spawner" }, layout),
    ).toBeUndefined();
    const shop = {
      ...point,
      kind: "shop",
      sourceClass: "ent_dota_shop",
      properties: {},
    } as const;
    const area = {
      shopType: "2",
      points: [
        { x: -2, y: -1 },
        { x: 2, y: -1 },
        { x: 0, y: 2 },
      ],
    };
    expect(templateKey(shop, { ...layout, shops: [area] })).toBe(
      "minimap_secretshop",
    );
    expect(
      templateKey(shop, {
        ...layout,
        shops: [area, { ...area, shopType: "0" }],
      }),
    ).toBeUndefined();
    const tower = {
      ...point,
      kind: "tower",
      sourceClass: "npc_dota_tower",
      properties: { subType: "tower1" },
    } as const;
    expect(templateKey(tower, layout)).toBeUndefined();
    const lanes = (["top", "mid", "bot"] as const).map((lane, i) => ({
      id: lane,
      team: "dire" as const,
      lane,
      vertices: [
        { x: -1, y: i - 1 },
        { x: 1, y: i - 1 },
      ],
    }));
    expect(templateKey(tower, { ...layout, lanes })).toBe("minimap_tower45");
    expect(templateKey({ ...tower, y: 1 }, { ...layout, lanes })).toBe(
      "minimap_tower90",
    );
  });
  it("keeps current point IDs and falls back on a missing or mismatched asset", async () => {
    const asset = manifest.assets.find(
      (a) => a.key === "minimap_creepcamp_mid",
    )!;
    const map = {
      provenance: { client_version: null },
      points: [point],
    } as MapPackage;
    for (const valid of [false, true]) {
      db.query.mockResolvedValueOnce({
        rows: [
          { key: asset.key, hash: valid ? asset.objectSha256 : "0".repeat(64) },
        ],
      });
      const result = await mapDisplayIcons("", map, "new");
      expect(result.templatePatch).toBe("7.41f");
      expect(result.points).toEqual(valid ? { [point.id]: asset.key } : {});
      expect(result.missing).toEqual(valid ? [] : [point.id]);
    }
  });
  it("overlaps the provider read without using its points for another map", async () => {
    const asset = manifest.assets.find(
      (a) => a.key === "minimap_creepcamp_mid",
    )!;
    db.query.mockClear();
    db.query.mockResolvedValueOnce({
      rows: [{ key: asset.key, hash: asset.objectSha256 }],
    });
    const available = readMarkerAvailability();
    const map = {
      provenance: { client_version: null },
      points: [point],
    } as MapPackage;
    const result = await mapDisplayIcons("", map, "new", available);
    expect(db.query).toHaveBeenCalledOnce();
    expect(db.query.mock.lastCall?.[1][1]).toContain(asset.key);
    expect(result.points).toEqual({ [point.id]: asset.key });
    expect(result.missing).toEqual([]);
  });
  it("shares only checked original marker images with the same database", async () => {
    const asset = manifest.assets.find(
      (a) => a.key === "minimap_creepcamp_mid",
    )!;
    const other = manifest.assets.find((a) => a.key === "minimap_tower90")!;
    const map = {
      provenance: { client_version: null },
      points: [point],
    } as MapPackage;
    const content = Buffer.from("small marker");
    const blob = {
      key: asset.key,
      hash: asset.objectSha256,
      content,
      mime_type: "image/png",
      content_sha256: sha256(content),
      logical_path: "marker",
    };
    const original = () =>
      readMapPackageIcon(asset.key, asset.objectSha256, null);
    db.query.mockClear();
    db.query.mockResolvedValueOnce({
      rows: [{ ...blob, content: Buffer.from("wrong") }],
    });
    await mapDisplayIcons("", map, "new");
    db.query.mockResolvedValueOnce({ rows: [] });
    expect(await original()).toBeNull();
    db.query.mockResolvedValueOnce({
      rows: [blob, { ...blob, key: other.key, hash: other.objectSha256 }],
    });
    await mapDisplayIcons("", map, "new");
    expect(db.query.mock.lastCall?.[1][1]).toEqual([asset.key]);
    expect((await original())?.content).toEqual(content);
    expect(db.query).toHaveBeenCalledTimes(3);
    db.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    expect(
      await readMapPackageIcon(asset.key, asset.objectSha256, 32),
    ).toBeNull();
    expect(
      await readMapPackageIcon(other.key, other.objectSha256, null),
    ).toBeNull();
    expect(db.query).toHaveBeenCalledTimes(5);
    const { getWebDatabase } = await import("@/server/db/client");
    const newReader = { query: vi.fn().mockResolvedValueOnce({ rows: [] }) };
    vi.mocked(getWebDatabase).mockResolvedValueOnce(
      newReader as unknown as Awaited<ReturnType<typeof getWebDatabase>>,
    );
    expect(await original()).toBeNull();
    expect(newReader.query).toHaveBeenCalledOnce();
  });
  it("uses a short title only for a matching composition", () => {
    const group = {
      id: "changed",
      tier: 0,
      spawnType: 9,
      label: "",
      members: [{ unit: "npc_dota_neutral_gnoll_assassin", count: 3 }],
      children: [],
    };
    expect(templateCampTitle(group)).toBe("豺狼人");
    group.members[0].count = 2;
    expect(templateCampTitle(group)).toBeUndefined();
  });
});
