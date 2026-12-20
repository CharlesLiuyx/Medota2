import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/attributes/owner/route";
import { GET as readSummary } from "@/app/api/attributes/route";

const source = vi.hoisted(() => ({
  release: vi.fn(),
  overview: vi.fn(),
  verifyIdentity: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/repositories/heroes", () => ({ getCatalogMeta: vi.fn() }));
vi.mock("@/server/services/releases", () => ({
  resolveRelease: source.release,
  getReleaseIndex: vi.fn(),
}));
vi.mock("@/server/repositories/attributes", () => ({
  getAttributeOverview: source.overview,
}));
vi.mock("@/server/db/client", () => ({
  getWebDatabase: async () => ({ verifyIdentity: source.verifyIdentity }),
}));
vi.mock("@/server/environment/contract", () => ({
  toPublicEnvironmentIdentity: (value: unknown) => value,
}));
const dataset = "00000000-0000-4000-8000-000000000001";
const release = "c:" + dataset;
const request = (extra = "") =>
  GET(
    new Request(
      "http://localhost/api/attributes/owner?" +
        new URLSearchParams({
          release,
          dataset,
          kind: "hero",
          owner: "axe",
        }) +
        extra,
    ),
  );
beforeEach(() => {
  vi.clearAllMocks();
  source.release.mockResolvedValue({ catalogId: dataset });
  source.verifyIdentity.mockResolvedValue({
    verified: true,
    environment: "test",
    dataClass: "sandbox",
    databaseName: "fixture",
    safeFingerprint: "local",
  });
});

it("returns the full denominator and source coverage alongside a filtered first slice", async () => {
  source.overview.mockResolvedValue({
    meta: { datasetVersionId: dataset },
    snapshot: {
      missing: ["单位"],
      summaries: [{ id: "strength" }, { id: "item~item_bracer~special" }],
    },
  });
  const result = await readSummary(
    new Request(
      `http://localhost/api/attributes?release=${release}&scope=common`,
    ),
  );
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({
    datasetVersionId: dataset,
    total: 1,
    totalAttributes: 2,
    missing: ["单位"],
    items: [{ id: "strength" }],
  });
});
it("sends only the pinned owner's fields, in order, with verified environment headers", async () => {
  source.overview.mockResolvedValue({
    meta: { datasetVersionId: dataset },
    snapshot: {
      missing: [],
      entries: [
        {
          id: "strength",
          zh: "力量",
          en: "Strength",
          relations: [
            {
              kind: "hero",
              owner: "axe",
              field: "base",
              value: "25",
              source: "private",
            },
            { kind: "item", owner: "axe", field: "bonus", value: "4" },
            { kind: "hero", owner: "other", field: "base", value: "17" },
            { kind: "hero", owner: "axe", field: "growth", value: "3" },
          ],
        },
      ],
    },
  });
  const response = await request();
  expect(response.status).toBe(200);
  expect(source.release).toHaveBeenCalledWith(release);
  expect(source.overview).toHaveBeenCalledWith(dataset);
  expect(response.headers.get("x-medota2-environment-verification")).toBe(
    "verified",
  );
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    release,
    dataset,
    kind: "hero",
    owner: "axe",
    references: [
      {
        id: "strength",
        zh: "力量",
        en: "Strength",
        field: "base",
        value: "25",
      },
      {
        id: "strength",
        zh: "力量",
        en: "Strength",
        field: "growth",
        value: "3",
      },
    ],
  });
});
it("rejects ambiguous, invisible and mismatched owners before reading the projection", async () => {
  for (const extra of [
    "&kind=unit",
    "&owner=other",
    "&lang=en",
    "&dataset=" + dataset,
  ])
    expect((await request(extra)).status).toBe(400);
  expect(source.release).not.toHaveBeenCalled();
  source.release
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ catalogId: "other" });
  expect((await request()).status).toBe(404);
  expect((await request()).status).toBe(409);
  expect(source.overview).not.toHaveBeenCalled();
});
