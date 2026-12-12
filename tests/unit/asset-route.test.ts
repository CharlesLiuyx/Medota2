import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getActiveEntityIcon: vi.fn(),
}));

vi.mock("@/server/repositories/assets", () => ({
  getActiveEntityIcon: mocks.getActiveEntityIcon,
}));

import { GET } from "@/app/valve-assets/[entity]/[key]/route";

const asset = {
  content: Buffer.from([1, 2, 3]),
  contentSha256: "a".repeat(64),
  mimeType: "image/webp",
  width: 128,
  height: 128,
  byteSize: 3,
  lodKey: "w128",
  targetWidth: 128,
  sourceType: "exact",
  logicalPath: "panorama/images/spellicons/antimage_blink_png.vtex_c",
};
const assetDatasetVersionId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  mocks.getActiveEntityIcon.mockReset();
  mocks.getActiveEntityIcon.mockResolvedValue(asset);
});

function requestIcon(entity: string, key: string, query = "", etag?: string) {
  const url = new URL(`http://localhost/valve-assets/${entity}/${key}`);
  url.search = query;
  const request = new Request(url);
  if (etag) request.headers.set("If-None-Match", etag);
  return GET(request, { params: Promise.resolve({ entity, key }) });
}

describe("database asset route", () => {
  it("returns the persisted LoD selected for the requested width", async () => {
    const response = await requestIcon("ability", "antimage_blink", "width=96");

    expect(mocks.getActiveEntityIcon).toHaveBeenCalledWith(
      "ability",
      "antimage_blink",
      96,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("content-length")).toBe("3");
    expect(response.headers.get("etag")).toBe(`"${asset.contentSha256}"`);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(response.headers.get("x-medota2-asset-lod")).toBe("w128");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array(asset.content),
    );
  });

  it("pins immutable assets to the requested dataset, with or without a width", async () => {
    const v7 = "01890f47-6e7a-7cc0-98f1-7c3a2bc91e13";
    for (const [entity, key, version, width] of [
      ["ability", "antimage_blink", assetDatasetVersionId, 96],
      ["unit", "npc_dota_creep_goodguys_melee", assetDatasetVersionId, 96],
      ["item", "item_blink", assetDatasetVersionId, 96],
      ["ability", "antimage_blink", v7, null],
    ] as const) {
      const query =
        width === null ? `v=${version}` : `v=${version}&width=${width}`;
      const response = await requestIcon(entity, key, query);
      expect
        .soft(mocks.getActiveEntityIcon, query)
        .toHaveBeenLastCalledWith(entity, key, width, version);
      expect.soft(response.status, entity).toBe(200);
      expect
        .soft(response.headers.get("cache-control"), entity)
        .toBe("private, max-age=31536000, immutable");
    }
  });

  it("revalidates the current asset head with its strong or weak ETag", async () => {
    const key = "npc_dota_hero_antimage";
    const first = await requestIcon("hero", key);
    expect(mocks.getActiveEntityIcon).toHaveBeenCalledWith("hero", key, null);
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toBe(`"${asset.contentSha256}"`);
    for (const prefix of ["", "W/"]) {
      const response = await requestIcon("hero", key, "", prefix + etag);
      expect(response.status).toBe(304);
      expect(response.headers.get("etag")).toBe(etag);
      expect(response.headers.get("cache-control")).toBe("private, no-cache");
    }
  });

  it("rejects invalid widths and dataset IDs before database access", async () => {
    const invalid = [
      "",
      "asset-dataset-2",
      "11111111111141118111111111111111",
      "11111111-1111-0111-8111-111111111111",
      "11111111-1111-4111-7111-111111111111",
      `${assetDatasetVersionId}extra`,
    ];
    for (const query of [
      "width=64.5",
      ...invalid.map((id) => `v=${encodeURIComponent(id)}`),
    ]) {
      const response = await requestIcon("ability", "antimage_blink", query);
      expect.soft(response.status, query).toBe(400);
      expect
        .soft(await response.text(), query)
        .toBe(
          query.startsWith("v=")
            ? "Invalid asset dataset version."
            : "Invalid asset width.",
        );
    }
    expect(mocks.getActiveEntityIcon).not.toHaveBeenCalled();
  });
});
