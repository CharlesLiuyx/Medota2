import { expect, it, vi } from "vitest";
import sharp from "sharp";
import { adaptItems } from "@/importers/dota-vpk/item-adapter";
import { prepareItemAssets } from "@/importers/valve-assets/item-assets";
const source = vi.hoisted(() => vi.fn());
vi.mock("@/importers/valve-assets/steam-static-assets", async (original) => ({
  ...(await original<object>()),
  readSteamStaticSource: source,
}));
const { items } = adaptItems(
  '"DOTAAbilities" { "item_blink" {} "item_recipe_blink" { "ItemRecipe" "1" } "item_recipe_test" { "ItemRecipe" "1" } }',
  {},
  {},
);
it("preserves native item artwork, shares the recipe icon and retains verified bytes in four LoDs", async () => {
  const bytes = await sharp({
    create: { width: 88, height: 64, channels: 3, background: "#223344" },
  })
    .png()
    .toBuffer();
  source.mockReset().mockImplementation(async (path: string) => ({
    bytes,
    mimeType: "image/png",
    width: 88,
    height: 64,
    logicalPath: path,
    sourceUrl: `https://cdn.steamstatic.com${path}`,
  }));
  const { bindings } = await prepareItemAssets(items);
  expect(source).toHaveBeenCalledTimes(2);
  source.mockResolvedValueOnce(null);
  const partial = await prepareItemAssets(items, undefined, true);
  expect(partial.source.missing).toEqual(["item_blink"]);
  expect(partial.bindings.map((b) => b.key)).toEqual([
    "item_recipe_blink",
    "item_recipe_test",
  ]);
  source.mockResolvedValueOnce(null);
  await expect(prepareItemAssets(items)).rejects.toThrow("item_blink");
  expect(bindings.map((b) => b.resolution)).toEqual([
    "icon",
    "shared_icon",
    "shared_icon",
  ]);
  expect(bindings[1].asset.objectSha256).toBe(bindings[2].asset.objectSha256);
  for (const binding of bindings) {
    expect(binding.asset.variants.map((v) => v.lodKey)).toEqual([
      "original",
      "w64",
      "w128",
      "w256",
    ]);
    expect(binding.asset.variants[0].bytes).toEqual(bytes);
    expect(binding.provenance).toMatchObject({
      source_commit: null,
      client_version: null,
    });
  }
});
it("fails the whole import when any native image is missing or identity is duplicated", async () => {
  source.mockReset().mockResolvedValue(null);
  await expect(prepareItemAssets(items)).rejects.toThrow(
    "Missing native item images",
  );
  await expect(prepareItemAssets([items[0], items[0]])).rejects.toThrow(
    "unique",
  );
});

it("only requests a pinned icon for its exact catalog and rejects different artwork", async () => {
  const { default: catalog } =
    await import("@/data/patch-notes/7.42a.manifest.json");
  source.mockReset().mockResolvedValue(null);
  const get = vi.fn(async () => new Response("wrong file"));
  vi.stubGlobal("fetch", get);
  vi.stubEnv("MEDOTA2_NETWORK_POLICY", "normal");
  try {
    const hood = { ...items[0], internalName: "item_berserkers_hood" };
    await expect(prepareItemAssets([hood], "unknown")).rejects.toThrow(
      "Missing native",
    );
    await expect(
      prepareItemAssets([items[0]], catalog.source_commit),
    ).rejects.toThrow("Missing native");
    expect(get).not.toHaveBeenCalled();
    await expect(
      prepareItemAssets([hood], catalog.source_commit),
    ).rejects.toThrow("checksum mismatch");
    expect(get).toHaveBeenCalledWith(
      expect.stringMatching(
        /^[^ ]+\/sikleq\/Sloppy\/[a-f0-9]{40}\/icons\/items\/berserkers_hood.png$/,
      ),
      expect.objectContaining({ redirect: "error" }),
    );
    vi.stubEnv("MEDOTA2_NETWORK_POLICY", "loopback-only");
    await expect(
      prepareItemAssets([hood], catalog.source_commit),
    ).rejects.toThrow("loopback-only");
    expect(get).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it("reads a matched native texture before CDN, rejects a revision conflict and isolates other builds", async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const {
    VALVE_ASSET_EXTRACTION_MANIFEST_FILE,
    VALVE_ASSET_EXTRACTION_SCHEMA,
    VALVE_ASSET_VPK_PATH_FILTERS,
  } = await import("@/importers/valve-assets/extraction-manifest");
  const root = await mkdtemp(join(tmpdir(), "medota-item-native-"));
  try {
    const native = { root, clientVersion: "7028", sourceRevision: "11335367" };
    const manifest = {
      schema: VALVE_ASSET_EXTRACTION_SCHEMA,
      schemaVersion: 1,
      clientVersion: native.clientVersion,
      sourceRevision: native.sourceRevision,
      steamSha256: "a".repeat(64),
      extractedAt: new Date().toISOString(),
      vpk: { byteSize: 123, sha256: "b".repeat(64) },
      source2Viewer: {
        version: "20",
        arguments: ["-d"],
        filters: VALVE_ASSET_VPK_PATH_FILTERS,
        extensions: ["vtex_c"],
        textureDecodeFlags: "auto",
        threads: 1,
      },
      extractedFileCount: 1,
    };
    await writeFile(
      join(root, VALVE_ASSET_EXTRACTION_MANIFEST_FILE),
      JSON.stringify(manifest),
    );
    const dir = join(root, "panorama/images/items");
    await mkdir(dir, { recursive: true });
    const bytes = await sharp({
      create: { width: 88, height: 64, channels: 3, background: "#123456" },
    })
      .png()
      .toBuffer();
    await writeFile(join(dir, "stone_of_recall.png"), bytes);
    const input = [{ ...items[0], internalName: "item_stone_of_recall" }];
    source.mockReset().mockResolvedValue(null);
    const result = await prepareItemAssets(input, undefined, false, native);
    expect(result.bindings[0].asset).toMatchObject({
      clientVersion: "7028",
      resolvedLogicalPath: "panorama/images/items/stone_of_recall_png.vtex_c",
    });
    expect(result.bindings[0].asset.variants).toHaveLength(4);
    expect(result.bindings[0].asset.variants[0].bytes).toEqual(bytes);
    expect(result.bindings[0].provenance).toMatchObject({
      native_vpk_sha256: manifest.vpk.sha256,
      source_revision: "11335367",
    });
    await expect(
      prepareItemAssets(input, undefined, false, {
        ...native,
        sourceRevision: "1",
      }),
    ).rejects.toThrow("build mismatch");
    expect(source).not.toHaveBeenCalled();
    await expect(
      prepareItemAssets(input, undefined, false, {
        ...native,
        clientVersion: "6993",
      }),
    ).rejects.toThrow("Missing native");
    expect(source).toHaveBeenCalledOnce();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
