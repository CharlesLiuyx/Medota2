import { beforeEach, expect, it, vi } from "vitest";
import {
  ENTITY_DIFF_VERSION,
  type EntityVersionDiff,
} from "@/domain/entity-version-diff";
import { canonicalJsonSha256 } from "@/lib/hash";
import type { ReleaseOption } from "@/domain/releases";
import { auditDirectory, auditRecord } from "@/presentation/change-audit";
import {
  prepareChangeResources,
  readChangeResource,
} from "@/server/services/change-resources";

const mocks = vi.hoisted(() => ({
  inputs: vi.fn(),
  project: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/services/entity-version-diff", () => ({
  entityDiffResourceId: (diff: EntityVersionDiff) =>
    diff.fromVersion + diff.toVersion,
}));
vi.mock("@/server/services/release-changes", () => ({
  readChangeInputs: mocks.inputs,
  getReleaseChangesView: mocks.project,
}));

const from: ReleaseOption = {
  id: "before",
  label: "before",
  patch: null,
  catalogId: "first",
  mapId: null,
  catalogClient: null,
  mapClient: null,
  sourceCommit: null,
  mapReason: null,
};
const to: ReleaseOption = {
  ...from,
  id: "after",
  label: "after",
  catalogId: "second",
};
const diff: EntityVersionDiff = {
  fromVersion: from.id,
  toVersion: to.id,
  diffVersion: ENTITY_DIFF_VERSION,
  status: "unchanged",
  implementationChanges: null,
  coverage: [],
  changes: [],
  unresolved: [],
};
const render = () => prepareChangeResources(diff, from, to, "zh-CN");

it.each([0, 2, 20, 23])(
  "keeps duplicate audit titles and exact evidence order with %i unresolved entries",
  (count) => {
    const unresolved = Array.from({ length: count }, (_, index) => ({
      entityType: "hero" as const,
      entityKey: "wolf",
      reason: String(index),
      sources: [],
    }));
    const technical: EntityVersionDiff["changes"] = Array.from(
      { length: 25 },
      (_, index) => ({
        entityType: "hero",
        entityKey: "wolf",
        path: "same",
        category: "property",
        operation: "added",
        before: { status: "absent" },
        after: { status: "value", value: index },
        beforeSources: [],
        afterSources: [],
        review: null,
      }),
    );
    const data = { unresolved, technical };
    const full = [...unresolved, ...technical];
    const directory = auditDirectory(data);
    expect(directory.titles).toEqual(
      full.map(
        (value) => "wolf · " + ("reason" in value ? value.reason : value.path),
      ),
    );
    expect(directory.initial).toEqual(full.slice(0, 20));
    full.forEach((record, index) =>
      expect(auditRecord(data, index)).toBe(record),
    );
    for (const index of [-1, 1.2, Number.NaN, full.length, 2 ** 53])
      expect(auditRecord(data, index)).toBeUndefined();
    expect(auditDirectory({ technical: [], unresolved: [] })).toEqual({
      titles: [],
      initial: [],
    });
  },
);

function inputs() {
  return {
    before: {},
    after: {},
    beforeTokens: {},
    afterTokens: {},
    oldPortraits: {},
    newPortraits: { wolf: { version: "portrait" } },
    oldItems: null,
    newItems: {
      snapshot: {},
      meta: { assetDatasetVersionId: "catalog" },
      imageVersion: "items",
    },
  };
}
beforeEach(() => {
  const current = inputs();
  mocks.inputs
    .mockReset()
    .mockImplementation(async (from, to, changes, locale) => ({
      from,
      to,
      changes,
      locale,
      ...current,
    }));
  mocks.project.mockReset().mockImplementation(() => ({
    groups: [],
    technical: [],
    references: [],
    patch: null,
  }));
});

it("rechecks inputs before reusing a comparison and recovers after a failed check", async () => {
  const a = await render();
  mocks.inputs.mockRejectedValueOnce(new Error("unavailable"));
  await expect(render()).rejects.toThrow("unavailable");
  const b = await render();
  expect(b.bundle).toBe(a.bundle);
  expect(mocks.inputs).toHaveBeenCalledTimes(3);
  expect(mocks.project).toHaveBeenCalledOnce();
  expect(readChangeResource(a.resourceId, diff, "en")).toBeUndefined();
  expect(
    readChangeResource(a.resourceId, { ...diff, toVersion: "other" }, "zh-CN"),
  ).toBeUndefined();
  await prepareChangeResources(diff, from, to, "en");
  expect(mocks.project).toHaveBeenCalledTimes(2);
});

it("does not conflate a shared evidence address with the latest displayed artwork", async () => {
  const initial = inputs();
  const { newItems } = initial;
  const set = (patch: Partial<typeof initial>) =>
    mocks.inputs.mockResolvedValue({
      from,
      to,
      changes: diff.changes,
      locale: "zh-CN",
      ...initial,
      ...patch,
    });
  set({});
  const first = await render();
  set({ newPortraits: { wolf: { version: "changed" } } });
  const other = await render();
  expect(other.resourceId).toBe(first.resourceId);
  expect(other.bundle).not.toBe(first.bundle);
  set({});
  expect((await render()).bundle).not.toBe(other.bundle);
  for (const patch of [
    { newItems: { ...newItems, imageVersion: "new" } },
    { newItems: { ...newItems, meta: { assetDatasetVersionId: "other" } } },
    { newItems: { ...newItems, snapshot: {} } },
    { afterTokens: {} },
    { before: {} },
  ]) {
    set({});
    const original = await render();
    set(patch);
    const next = await render();
    expect(next.bundle).not.toBe(original.bundle);
    expect((await render()).bundle).toBe(next.bundle);
  }
  expect(mocks.project).toHaveBeenCalledTimes(12);
});

it("coalesces concurrent builds after checking each input and releases failed work", async () => {
  const error = new Error("projection failed");
  mocks.project.mockRejectedValueOnce(error);
  const failed = await Promise.allSettled([render(), render()]);
  expect(failed).toEqual([
    { status: "rejected", reason: error },
    { status: "rejected", reason: error },
  ]);
  expect(mocks.project).toHaveBeenCalledOnce();
  const [a, b] = await Promise.all([render(), render()]);
  expect(a.bundle).toBe(b.bundle);
  expect(mocks.inputs).toHaveBeenCalledTimes(4);
  expect(mocks.project).toHaveBeenCalledTimes(2);
});

it.each([0, 1, 64, 65, 129])(
  "preserves the canonical evidence address for %i raw records",
  async (length) => {
    const unresolved = Array.from({ length }, (_, i) => ({
      reason: '含引号"与换行\n🌲' + i,
      entityType: "hero" as const,
      entityKey: "wolf",
      sources: [],
    }));
    const technical: EntityVersionDiff["changes"] = unresolved.map(
      ({ entityType, entityKey, reason }) => ({
        entityKey,
        entityType,
        path: reason,
        category: "property",
        operation: "added",
        before: { status: "absent" },
        after: { status: "value", value: { z: 0, a: [false, reason] } },
        beforeSources: [],
        afterSources: [],
        review: null,
      }),
    );
    mocks.project.mockResolvedValueOnce({
      groups: [],
      technical,
      patch: null,
      references: [],
    });
    const result = await prepareChangeResources(
      { ...diff, unresolved },
      from,
      to,
      "zh-CN",
    );
    expect(result.resourceId).toBe(
      canonicalJsonSha256([
        "change-evidence/1",
        diff.fromVersion + diff.toVersion,
        "zh-CN",
        [],
        technical,
        unresolved,
      ]),
    );
  },
);
