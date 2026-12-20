import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { GET } from "@/app/map/assets/[name]/route";
import { fittedOverviewUrl, overviewSize } from "@/server/map/overview";
import {
  loadMapAsset,
  loadMapPackage,
  mapCollectionSchema,
  smallRasterBytes,
} from "@/server/map/packages";
import { sha256 } from "@/importers/dota-map/files";

it("inlines only small overlays verified against the selected map", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "map-overlay-"));
  try {
    const file = "height.webp";
    const bytes = Buffer.from("checked overlay");
    const layer = { file, sha256: sha256(bytes) } as const;
    await writeFile(resolve(root, file), bytes);
    expect(await smallRasterBytes(root, layer)).toBe(bytes.toString("base64"));
    const large = Buffer.alloc(16 * 1024 + 1);
    await writeFile(resolve(root, file), large);
    await expect(smallRasterBytes(root, layer)).rejects.toThrow(
      "checksum mismatch",
    );
    expect(
      await smallRasterBytes(root, { file, sha256: sha256(large) }),
    ).toBeUndefined();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("serves two independently pinned versions concurrently, rejects mixed images and never substitutes missing versions", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "map-versions-"));
  try {
    const versions = [];
    for (const [i, patch] of ["7.41e", "7.41f"].entries()) {
      await mkdir(resolve(root, patch));
      const image = Buffer.from(`image-${patch}`);
      const map = {
        schemaVersion: 1,
        mapName: "dota",
        bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
        image: {
          file: "overview.webp",
          sha256: sha256(image),
          width: 4096,
          height: 4096,
        },
        points: [
          {
            id: "tower",
            label: "塔",
            kind: "tower",
            x: i * 10,
            y: 0,
            z: null,
            team: "unknown",
            sourceClass: "npc_dota_tower",
            sourcePath: "fixture",
            properties: {},
          },
        ],
        provenance: {
          source_repository: "fixture",
          source_commit: "a".repeat(40),
          source_path: ["fixture"],
          client_version: null,
          public_source: {
            patch,
            verification: "source-declared",
            map_sha1: String(i).repeat(40),
            steam_depot: "373301",
            steam_manifest: "123",
            attribution: "fixture",
          },
          imported_at: new Date().toISOString(),
          importer_version: "fixture",
          schema_version: "map-v1",
          files: [{ path: "fixture", sha256: "a".repeat(64) }],
        },
        coverage: {
          terrain: "source-filmmaker",
          entities: "static-point-entities",
          navigation: false,
          elevation: false,
          vision: false,
          skippedEntities: 0,
          unknownClasses: [],
        },
      };
      const bytes = JSON.stringify(map);
      await writeFile(resolve(root, patch, "map.json"), bytes);
      await writeFile(resolve(root, patch, "overview.webp"), image);
      versions.push({
        id: patch,
        patch,
        path: patch,
        clientVersion: null,
        revision: sha256(bytes),
      });
    }
    const index = resolve(root, "versions.json"),
      collection = { schemaVersion: 1, defaultVersion: "7.41f", versions };
    await writeFile(index, JSON.stringify(collection));
    const [a, b] = await Promise.all([
      loadMapPackage(index, undefined, "7.41e"),
      loadMapPackage(index, undefined, "7.41f"),
    ]);
    vi.stubEnv("DOTA_MAP_COLLECTION_PATH", index);
    try {
      const reader = await vi.importActual<
        typeof import("@/server/map/collection")
      >("@/server/map/collection");
      expect(await reader.getMapVersions()).toMatchObject({
        defaultVersion: "7.41f",
        versions: versions.map(({ id, revision }) => ({
          id,
          overviewUrl: fittedOverviewUrl(revision, id),
        })),
      });
      expect((await reader.readMapPackage("7.41e"))?.map).toBe(a!.map);
      expect(
        (
          await reader.readMapImage("7.41f", "overview.webp", b!.revision)
        )?.bytes.toString(),
      ).toBe("image-7.41f");
      await expect(
        reader.readMapImage("7.41e", "overview.webp", b!.revision),
      ).resolves.toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
    expect(a!.map.points[0].x).toBe(0);
    expect(b!.map.points[0].x).toBe(10);
    expect(
      (await loadMapAsset(
        index,
        undefined,
        "7.41e",
        "overview.webp",
        a!.revision,
      ))!.bytes.toString(),
    ).toBe("image-7.41e");
    expect(
      await loadMapAsset(
        index,
        undefined,
        "7.41e",
        "overview.webp",
        b!.revision,
      ),
    ).toBe(null);
    expect(
      await loadMapAsset(index, undefined, "7.41f", "height.webp", b!.revision),
    ).toBe(null);
    expect(await loadMapPackage(index, undefined, "7.41d")).toBe(null);
    expect((await loadMapPackage(index, undefined, "7.41e"))?.map).toBe(a!.map);
    // Production page and image handlers can run in separate module graphs.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("medota2ParsedMaps", undefined);
    try {
      vi.resetModules();
      const page = await import("@/server/map/packages");
      const first = await page.loadMapPackage(index, undefined, "7.41e");
      vi.resetModules();
      const route = await import("@/server/map/packages");
      expect(route.loadMapPackage).not.toBe(page.loadMapPackage);
      const again = await route.loadMapPackage(index, undefined, "7.41e");
      expect(again?.map).toBe(first!.map);
      expect(
        (await route.loadMapPackage(index, undefined, "7.41f"))?.map,
      ).not.toBe(first!.map);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
    const sourcePath = resolve(root, "7.41e/map.json");
    const original = await readFile(sourcePath, "utf8");
    await writeFile(sourcePath, original + " ");
    await expect(loadMapPackage(index, undefined, "7.41e")).rejects.toThrow(
      "checksum",
    );
    await writeFile(sourcePath, original);
    expect(
      mapCollectionSchema.safeParse({
        ...collection,
        versions: [versions[0], versions[0]],
      }).success,
    ).toBe(false);
    await writeFile(resolve(root, "7.41e/overview.webp"), "tampered");
    await expect(
      loadMapAsset(index, undefined, "7.41e", "overview.webp", a!.revision),
    ).rejects.toThrow("checksum");
    await writeFile(
      index,
      JSON.stringify({
        ...collection,
        versions: [{ ...versions[0], patch: "7.41f" }, versions[1]],
      }),
    );
    await expect(loadMapPackage(index, undefined, "7.41e")).rejects.toThrow(
      "identity",
    );
    await writeFile(
      index,
      JSON.stringify({
        ...collection,
        versions: [{ ...versions[0], path: "../escape" }, versions[1]],
      }),
    );
    await expect(loadMapPackage(index, undefined, "7.41e")).rejects.toThrow(
      "relative path",
    );
    expect(
      (await readFile(resolve(root, "7.41f/overview.webp"))).toString(),
    ).toBe("image-7.41f");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const readMapImage = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/config/peer-preview", () => ({ peerPreview: async () => null }));
vi.mock("@/server/map/collection", () => ({ readMapImage }));
vi.mock("@/server/map/store", () => {
  throw new Error("Map images and the release index must not load the viewer");
});

it("serves one bounded overview size after verifying the original on every request", async () => {
  const bytes = await sharp({
    create: { width: 2048, height: 1024, channels: 3, background: "#002244" },
  })
    .webp()
    .toBuffer();
  const original = { bytes, sha256: sha256(bytes), revision: "revision" };
  readMapImage.mockResolvedValue(original);
  const path = fittedOverviewUrl("revision", "version");
  const request = (path: string, etag?: string) => {
    const url = new URL(path, "http://localhost");
    const name = url.pathname.split("/").at(-1)!;
    return GET(
      new Request(url, { headers: etag ? { "If-None-Match": etag } : {} }),
      { params: Promise.resolve({ name }) },
    );
  };
  for (const bad of [
    path + "&size=1536",
    path.replace("size=1536", "size=9000"),
    path.replace("overview.webp", "height.webp"),
  ])
    expect((await request(bad)).status).toBe(404);
  expect(readMapImage).not.toHaveBeenCalled();
  const fitted = await request(path);
  const output = Buffer.from(await fitted.arrayBuffer());
  expect(readMapImage).toHaveBeenCalledWith(
    "version",
    "overview.webp",
    "revision",
  );
  expect(await sharp(output).metadata()).toMatchObject({
    width: overviewSize,
    height: overviewSize / 2,
    format: "webp",
  });
  const etag = fitted.headers.get("etag")!;
  expect(etag).toBe(`"${sha256(output)}"`);
  expect((await request(path, etag)).status).toBe(304);
  const full = await request(path.split("&size")[0], etag);
  expect(full.headers.get("etag")).toBe(`"${original.sha256}"`);
  expect(Buffer.from(await full.arrayBuffer())).toEqual(bytes);
  readMapImage.mockResolvedValueOnce(null);
  expect((await request(path, etag)).status).toBe(404);
  expect(readMapImage).toHaveBeenCalledTimes(4);
});
