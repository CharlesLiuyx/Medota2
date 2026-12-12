import { expect, it } from "vitest";
import { parseSloppyBounds, parseSloppyMap } from "@/importers/dota-map/sloppy";

const sha = "a".repeat(40),
  manifest = "123456789";
const fixture = {
  source: `game files: maps/dota.vpk of 7.41e (sha1 ${sha}; Steam depot 373301 manifest ${manifest})`,
  data: {
    npc_dota_tower: [
      { x: -3952, y: -6112, subType: "tower3", newKey: "preserved" },
    ],
    npc_dota_lantern: [{ x: 7918, y: -1524 }],
    npc_dota_watch_tower: [{ x: -4096, y: -448 }],
    trigger_multiple: [
      {
        name: "camp",
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
          { x: 5, y: 6 },
        ],
      },
    ],
  },
  counts: {
    npc_dota_tower: 1,
    npc_dota_lantern: 1,
    npc_dota_watch_tower: 1,
    trigger_multiple: 1,
  },
};
it("keeps patch identity exact across filename, manifest and embedded VPK evidence", () => {
  const result = parseSloppyMap(fixture, "7.41e", sha, manifest, "fixture");
  expect(result.points).toHaveLength(3);
  expect(result.points[0]).toMatchObject({
    label: "3 级防御塔",
    z: null,
    team: "unknown",
    properties: { newKey: "preserved" },
  });
  expect(result.points[1].kind).toBe("watcher");
  expect(result.points[2].kind).toBe("outpost");
  expect(result.zones[0].vertices).toHaveLength(3);
  for (const [patch, hash, depotManifest] of [
    ["7.41", sha, manifest],
    ["7.41f", sha, manifest],
    ["7.41e", "b".repeat(40), manifest],
    ["7.41e", sha, "999"],
  ])
    expect(() =>
      parseSloppyMap(fixture, patch, hash, depotManifest, "fixture"),
    ).toThrow("disagree");
  expect(() =>
    parseSloppyMap(
      { ...fixture, counts: { ...fixture.counts, npc_dota_tower: 2 } },
      "7.41e",
      sha,
      manifest,
      "fixture",
    ),
  ).toThrow("count mismatch");
});
it("maps the source crop to world bounds, independently of the native minimap transform", () => {
  const b = parseSloppyBounds({
    xBounds: [-100, 100],
    yBounds: [100, -100],
    mapW: 2000,
    mapH: 2000,
    canvasScale: 2,
    crop: { x: 100, y: 200, w: 800, h: 600 },
  });
  expect(b).toEqual({ minX: -80, maxX: 80, minY: -60, maxY: 60 });
  expect(() => parseSloppyBounds({})).toThrow();
});

it("checks revisioned point sources against the exact VPK and validates skipped geometry", () => {
  const filename = "data/map/mapdata_742a-v3.json";
  const raw = {
    source: "game files: maps/" + sha + ".vpk",
    data: { ...fixture.data, trigger_shop: [fixture.data.trigger_multiple[0]] },
    counts: { ...fixture.counts, trigger_shop: 1 },
  };
  const parse = (path = filename, hash = sha, revision = "7.42a-v3") =>
    parseSloppyMap(raw, revision, hash, manifest, path);
  expect(parse()).toMatchObject({ skippedEntities: 1 });
  expect(() => parse(filename, "1".repeat(40))).toThrow("disagree");
  expect(() => parse(filename, sha, "7.42a-v2")).toThrow("disagree");
  expect(() => parse(filename, sha, "7.42a")).toThrow("disagree");
  raw.data.trigger_shop = [{ name: "invalid", points: [] }];
  expect(() => parse()).toThrow();
});

import { publicGeometry } from "@/importers/dota-map/public-geometry";
import {
  mapRevisions,
  optionalLayers,
} from "@/importers/dota-map/public-package";
import {
  publicHeights,
  publicNavigation,
  decodeHeight,
} from "@/importers/dota-map/public-terrain";
import { gzipSync } from "node:zlib";
import sharp from "sharp";

it("considers only exact revisions and keeps revision suffixes on optional layers", () => {
  expect(
    mapRevisions("7.42", {
      patches: { "7.42-v3": {}, "7.42": {}, "7.42a": {}, "7.42-v1/other": {} },
    }),
  ).toEqual(["7.42", "7.42-v3"]);
  expect(optionalLayers("7.42a-v3")).toContain(
    "data/map/gridnav_742a-v3.gnv.gz",
  );
});
it("requires six distinct lane chains and permits terminal self references only", () => {
  const data = {
    path_corner: [
      { name: "a", next: "b", x: 4, y: 6 },
      { name: "b", next: "b", x: 5, y: 7 },
    ],
    npc_dota_spawner: ["good", "bad"].flatMap((team) =>
      ["top", "mid", "bot"].map((lane) => ({
        team,
        lane,
        x: 1,
        y: 2,
        first: "a",
      })),
    ),
    trigger_shop: [],
    trigger_no_wards: [],
    trigger_boss_attackable: [],
    dota_movespeed_modifier_path: [],
  };
  expect(publicGeometry(data).lanes[0].vertices).toEqual([
    { x: 1, y: 2 },
    { x: 4, y: 6 },
    { x: 5, y: 7 },
  ]);
  data.path_corner[1].next = "a";
  expect(() => publicGeometry(data)).toThrow("Cyclic");
  data.path_corner[1].next = "absent";
  expect(() => publicGeometry(data)).toThrow("Unknown");
  data.path_corner[1].next = "";
  data.npc_dota_spawner.pop();
  expect(() => publicGeometry(data)).toThrow("Incomplete");
});
it("decodes the pinned grid frame and the north-first u16 height lattice without filling holes", async () => {
  const raw = Buffer.alloc(32 + 320 * 328);
  raw.writeUInt32LE(0xfadebead);
  raw.writeFloatLE(64, 4);
  raw.writeUInt32LE(320, 16);
  raw.writeUInt32LE(328, 20);
  raw.writeInt32LE(-160, 24);
  raw.writeInt32LE(-168, 28);
  expect(publicNavigation(gzipSync(raw)).equals(raw)).toBe(true);
  raw.writeInt32LE(-167, 28);
  expect(() => publicNavigation(gzipSync(raw))).toThrow("frame");
  const bytes = Buffer.alloc(640 * 656 * 2);
  bytes.writeUInt16LE(1152, 655 * 640 * 2);
  bytes.writeUInt16LE(997, 0);
  const grid = publicHeights(bytes);
  expect(grid.heightAt(-10240, -10752)).toBe(128);
  expect(grid.heightAt(-10225, -10752)).toBe(128);
  expect(grid.heightAt(-10224, -10752)).toBeNull();
  expect(grid.heightAt(-10240, 10208)).toBe(-27);
  expect(grid.heightAt(-10240, 10240)).toBeNull();
  const png = await sharp({
    create: { width: 640, height: 656, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await expect(decodeHeight(png)).rejects.toThrow("16-bit");
});
