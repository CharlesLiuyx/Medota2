import { afterEach, expect, it, vi } from "vitest";
import type { ReleaseOption } from "@/domain/releases";

const state = vi.hoisted(() => ({
  scope: vi.fn(),
  meta: vi.fn(),
  project: vi.fn(),
  releases: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/services/releases", () => ({
  getReleaseIndex: state.releases,
}));
vi.mock("@/server/services/resource-scope", () => ({
  verifiedResourceScope: state.scope,
}));
vi.mock("@/server/repositories/heroes", () => ({ getCatalogMeta: state.meta }));
vi.mock("@/server/repositories/units", () => ({
  readUnitSnapshot: async () => ({ provenance: { files: ["units"] } }),
}));
vi.mock("@/server/map/collection", () => ({ readMapPackage: vi.fn() }));
vi.mock("@/server/db/client", () => ({
  getWebDatabase: async () => ({
    readSnapshot: async (run: () => Promise<void>) => run(),
  }),
}));
vi.mock("@/server/catalog-version-snapshot", () => ({
  CATALOG_PROJECTION: "fixture",
  populateCatalogVersion: state.project,
}));
vi.mock("@/server/services/release-changes", () => ({
  readChangeInputs: async (
    from: ReleaseOption,
    to: ReleaseOption,
    changes: unknown[],
    locale: string,
  ) => ({ from, to, changes, locale }),
  getReleaseChangesView: () => ({
    groups: [],
    technical: [],
    references: [],
    patch: null,
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.resetAllMocks();
});

const before: ReleaseOption = {
  id: "a",
  label: "a",
  patch: null,
  catalogId: "a",
  mapId: null,
  catalogClient: null,
  mapClient: null,
  sourceCommit: null,
  mapReason: null,
};
const after = { ...before, id: "b", label: "b", catalogId: "b" };

async function entry() {
  vi.resetModules();
  const { getEntityVersionDiff } =
    await import("@/server/services/entity-version-diff");
  const evidence = await import("@/server/services/change-resources");
  return { getEntityVersionDiff, ...evidence };
}

it.each(["production", "development"] as const)(
  "bounds change evidence across page and route modules in %s",
  async (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubGlobal("medota2EntityVersions", undefined);
    vi.stubGlobal("medota2ChangeResources", undefined);
    state.releases.mockResolvedValue({ releases: [before, after] });
    state.scope.mockResolvedValue("verified-a");
    let assets = "icons-a";
    state.meta.mockImplementation(async (id: string) => ({
      datasetVersionId: id,
      assetDatasetVersionId: assets,
    }));
    const page = await entry();
    const first = await page.getEntityVersionDiff(before.id, after.id);
    const { resourceId, bundle } = await page.prepareChangeResources(
      first,
      before,
      after,
      "zh-CN",
    );
    const route = await entry();
    expect(route.getEntityVersionDiff).not.toBe(page.getEntityVersionDiff);
    const second = await route.getEntityVersionDiff(before.id, after.id);
    expect(state.scope).toHaveBeenCalledTimes(4);
    const hit = route.readChangeResource(resourceId, second, "zh-CN");
    if (mode === "production") {
      expect(second).toBe(first);
      expect(hit).toBe(bundle);
      expect(state.project).toHaveBeenCalledTimes(2);
    } else {
      expect(second).not.toBe(first);
      expect(hit).toBeUndefined();
      expect(state.project).toHaveBeenCalledTimes(4);
    }
    expect(route.readChangeResource(resourceId, second, "en")).toBeUndefined();
    assets = "icons-b";
    const differentHead = await route.getEntityVersionDiff(before.id, after.id);
    expect(differentHead).not.toBe(second);
    expect(
      route.readChangeResource(resourceId, differentHead, "zh-CN"),
    ).toBeUndefined();
    assets = "icons-a";
    state.scope.mockResolvedValue("verified-b");
    const other = await route.getEntityVersionDiff(before.id, after.id);
    expect(
      route.readChangeResource(resourceId, other, "zh-CN"),
    ).toBeUndefined();
    state.scope.mockRejectedValue(new Error("denied"));
    await expect(
      route.getEntityVersionDiff(before.id, after.id),
    ).rejects.toThrow("denied");
    state.scope.mockResolvedValue("verified-a");
    state.releases.mockResolvedValue({ releases: [before] });
    await expect(
      route.getEntityVersionDiff(before.id, after.id),
    ).rejects.toThrow("版本未收录");
  },
);
