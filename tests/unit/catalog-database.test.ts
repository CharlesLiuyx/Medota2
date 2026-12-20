import { expect, it, vi } from "vitest";
import { getAbilityOverview } from "@/server/repositories/abilities";
import { getCatalogDatabase } from "@/server/repositories/catalog-database";
import { parseAbilityFilters } from "@/server/services/ability-filters";
import { resolvePageRelease, resolveRelease } from "@/server/services/releases";

const { database, check, meta, choices, pair } = vi.hoisted(() => ({
  database: vi.fn(),
  check: vi.fn(),
  meta: vi.fn(),
  choices: vi.fn(),
  pair: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({ getWebDatabase: database }));
vi.mock("@/server/db/migrations", () => ({ assertSchemaCurrent: check }));
vi.mock("@/server/map/collection", () => ({
  getMapVersions: async () => null,
}));
vi.mock("@/server/repositories/heroes", () => ({
  getCatalogMeta: meta,
  getHeroChoices: choices,
  assertCatalogDatasetPairAvailable: pair,
}));

it("shares only a verified reader's schema check and retries after a failure", async () => {
  const first = {};
  const second = {};
  database.mockResolvedValue(first);
  check.mockResolvedValue("current");
  const [a, b] = await Promise.all([
    getCatalogDatabase(),
    getCatalogDatabase(),
  ]);
  expect(a).toBe(first);
  expect(b).toBe(first);
  expect(check).toHaveBeenCalledTimes(1);
  database.mockResolvedValue(second);
  check.mockRejectedValueOnce(new Error("migration mismatch"));
  await expect(getCatalogDatabase()).rejects.toThrow("migration mismatch");
  await expect(getCatalogDatabase()).resolves.toBe(second);
  expect(check).toHaveBeenCalledTimes(3);
  expect(database).toHaveBeenCalledTimes(4);
});

it("overlaps the pinned page metadata read with the release index without admitting hidden versions", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const release = `c:${id}`;
  const visible = { rows: [{ id, client: "7028", current: true }] };
  const query = vi.fn().mockResolvedValue(visible);
  database.mockResolvedValue({ identity: { environment: "test" }, query });
  meta.mockResolvedValue({ datasetVersionId: id });
  let finish!: (value: typeof visible) => void;
  query.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const pending = resolvePageRelease("/heroes/axe", { release });
  await vi.waitFor(() => expect(query).toHaveBeenCalledTimes(1));
  expect(meta).toHaveBeenCalledWith(id);
  finish(visible);
  await expect(pending).resolves.toMatchObject({ catalogId: id });

  meta.mockClear();
  await resolveRelease(release);
  await resolvePageRelease("/changes", { release });
  await resolvePageRelease("/map", { release });
  await expect(
    resolvePageRelease("/heroes", { release: [release] }),
  ).rejects.toThrow();
  expect(meta).not.toHaveBeenCalled();

  query.mockResolvedValueOnce({ rows: [] });
  await expect(resolvePageRelease("/heroes", { release })).rejects.toThrow();
  expect(meta).toHaveBeenCalledTimes(1);
  meta.mockRejectedValueOnce(new Error("identity mismatch"));
  await expect(resolvePageRelease("/items", { release })).rejects.toThrow(
    "identity mismatch",
  );
});

it("loads hero choices alongside the first ability slice only after catalog admission", async () => {
  const id = "00000000-0000-4000-8000-000000000011";
  const assets = "00000000-0000-4000-8000-000000000012";
  const admitted = { datasetVersionId: id, assetDatasetVersionId: assets };
  const heroes = [{ slug: "axe", zhName: "斧王", enName: "Axe" }];
  const { filters } = parseAbilityFilters({});
  database.mockResolvedValue({});
  meta.mockResolvedValueOnce(null).mockResolvedValue(admitted);
  choices.mockResolvedValue(heroes);
  await expect(getAbilityOverview(filters, id)).resolves.toMatchObject({
    heroes: [],
    slice: null,
  });
  expect(choices).not.toHaveBeenCalled();
  expect(pair).not.toHaveBeenCalled();

  let rejectPair!: (reason: Error) => void;
  pair.mockReturnValueOnce(new Promise((_, reject) => (rejectPair = reject)));
  const pending = getAbilityOverview(filters, id);
  await vi.waitFor(() => expect(pair).toHaveBeenCalledWith(id, assets));
  expect(choices).toHaveBeenCalledWith(id);
  rejectPair(new Error("asset version unavailable"));
  await expect(pending).rejects.toThrow("asset version unavailable");

  await expect(getAbilityOverview(null, id)).resolves.toMatchObject({
    heroes,
    meta: admitted,
    slice: { ...admitted, items: [] },
  });
  expect(pair).toHaveBeenCalledTimes(1);
});
