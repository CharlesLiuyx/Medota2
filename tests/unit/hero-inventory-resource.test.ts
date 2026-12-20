import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/catalog/hero-inventory/route";
import { adaptItems } from "@/importers/dota-vpk/item-adapter";
import { heroInventorySource } from "@/server/services/hero-inventory";
import { pickerIconGroup } from "@/server/repositories/item-icon-groups";
import { sha256 } from "@/lib/hash";

const { overview, verify } = vi.hoisted(() => ({
  overview: vi.fn(),
  verify: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/repositories/items", () => ({ getItemOverview: overview }));
vi.mock("@/server/db/client", () => ({
  getWebDatabase: async () => ({ verifyIdentity: verify }),
}));
vi.mock("@/server/environment/contract", () => ({
  toPublicEnvironmentIdentity: (value: unknown) => value,
}));
vi.mock("@/server/repositories/heroes", () => ({ getCatalogMeta: vi.fn() }));

const dataset = "00000000-0000-4000-8000-000000000001";
const items = {
  imageVersion: "icons",
  meta: {
    datasetVersionId: dataset,
    sourceRepository: "dota_vpk_updates",
    sourceCommit: "f4c45719314754567cb4ef4fe343bbc790a311f4",
    clientVersion: "6944",
  },
  snapshot: adaptItems(
    '"DOTAAbilities" { "item_bracer" { "ItemCost" "505" "AbilityValues" { "bonus_strength" "5" } } }',
    {},
    {},
  ),
} as Parameters<typeof heroInventorySource>[0];
const read = (href: string) =>
  GET(new Request(new URL(href, "http://localhost")));
beforeEach(() => {
  vi.clearAllMocks();
  overview.mockResolvedValue(items);
  verify.mockResolvedValue({
    verified: true,
    environment: "test",
    dataClass: "sandbox",
    databaseName: "fixture",
    safeFingerprint: "local",
  });
});

it("shares one immutable projection with document visits and verifies its dataset, primary and environment", async () => {
  items.snapshot = { ...items.snapshot! };
  const first = heroInventorySource(items, "strength", "empty");
  expect(pickerIconGroup("icons", "item_bracer", 48)).toContain("item_bracer");
  expect(first.catalogJson).toContain("item_bracer");
  const doc = heroInventorySource(items, "strength", "document");
  expect(first).toEqual(doc);
  expect(doc.catalogJson).toContain("item_bracer");
  expect(heroInventorySource(items, "strength", null)).toEqual(doc);
  const link = heroInventorySource(items, "strength", "empty");
  expect(link.catalogJson).toBeNull();
  expect(link.imageVersion).toBe("icons");
  expect(link.url).toBe(doc.url);
  const response = await read(link.url!);
  expect(response.status).toBe(200);
  expect(response.headers.get("x-medota2-environment-verification")).toBe(
    "verified",
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(overview).toHaveBeenCalledWith(dataset, false);
  expect(await response.json()).toEqual({
    dataset,
    primary: "strength",
    revision: sha256(doc.catalogJson!),
    catalog: JSON.parse(doc.catalogJson!),
  });
  expect((await read(link.url!.replace("strength", "agility"))).status).toBe(
    409,
  );
  expect(
    (await read(link.url!.replace(/v=.+/u, "v=" + "0".repeat(64)))).status,
  ).toBe(409);
});

it("accepts an independently loaded snapshot of the same files but rejects changed sources", async () => {
  const snapshotAt = (imported_at: string, hash = "a".repeat(64)) => ({
    ...items,
    snapshot: {
      ...items.snapshot!,
      provenance: {
        imported_at,
        files: [{ source_path: "scripts/npc/items.txt", raw_sha256: hash }],
      },
    },
  });
  const page = snapshotAt("2026-12-19T01:00:00.000Z");
  const api = snapshotAt("2026-12-19T01:00:01.000Z");
  const doc = heroInventorySource(page, "strength", "document");
  const link = heroInventorySource(page, "strength", "empty");
  expect(link.catalogJson).toBeNull();
  expect(JSON.parse(doc.catalogJson!).provenance.imported_at).toEqual(
    page.snapshot.provenance.imported_at,
  );
  overview.mockResolvedValueOnce(api);
  const response = await read(link.url!);
  expect(response.status).toBe(200);
  expect((await response.json()).catalog.provenance.imported_at).toEqual(
    api.snapshot.provenance.imported_at,
  );
  overview.mockResolvedValueOnce(
    snapshotAt(page.snapshot.provenance.imported_at, "b".repeat(64)),
  );
  expect((await read(link.url!)).status).toBe(409);
});

it("rejects ambiguous or unavailable inventory sources and fails closed on identity errors", async () => {
  const { url } = heroInventorySource(items, "strength", "empty");
  for (const invalid of [
    url + "&primary=agility",
    url!.replace("strength", "other"),
    url!.replace(dataset, "bad"),
    url!.replace(/v=.+/u, "v=0"),
  ])
    expect((await read(invalid)).status).toBe(400);
  expect(overview).not.toHaveBeenCalled();
  verify.mockRejectedValueOnce(new Error("identity mismatch"));
  await expect(read(url!)).rejects.toThrow("identity mismatch");
  expect(overview).not.toHaveBeenCalled();
  overview.mockResolvedValueOnce({ meta: null });
  expect((await read(url!)).status).toBe(404);
  overview.mockResolvedValueOnce({ ...items, snapshot: null });
  expect((await read(url!)).status).toBe(503);
});
