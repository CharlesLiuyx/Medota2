import { describe, expect, it, vi } from "vitest";
import {
  arrayContentBytes,
  attributeEntryBytes,
} from "@/server/services/projection-size";
vi.mock("server-only", () => ({}));
import {
  compareEntityVersions,
  compareEntityVersionBatches,
  ENTITY_KINDS,
  type EntityVersionSnapshot,
  type EntityVersionState,
} from "@/domain/entity-version-diff";
import { readReleaseParameter, withRelease } from "@/domain/releases";
const evidence = [
  {
    repository: "synthetic-fixture",
    commit: null,
    path: "fixture.json",
    line: null,
    sha256: "a".repeat(64),
    clientVersion: "fixture-1",
  },
];
const entity = (
  key: string,
  fields: Record<string, unknown>,
): EntityVersionState => ({ key, fields, sources: evidence });
function snapshot(version: string): EntityVersionSnapshot {
  return {
    version,
    implementation: { parser: "fixture-v1" },
    groups: Object.fromEntries(
      ENTITY_KINDS.map((k) => [
        k,
        {
          status: "complete",
          reason: null,
          identityScheme: `${k}-fixture`,
          entities: [],
        },
      ]),
    ),
  };
}
describe("version state and endpoint semantics", () => {
  it("compares nested fields independently of insertion order but preserves list order and validation", () => {
    const a = snapshot("fixture:A"),
      b = snapshot("fixture:B");
    const compare = (left: unknown, right: unknown) => {
      a.groups.hero!.entities = [entity("x", { field: left })];
      b.groups.hero!.entities = [entity("x", { field: right })];
      return compareEntityVersions(a, b).changes;
    };
    const base = { list: [0, { text: "a", value: true }], extra: null };
    expect(
      compare(base, { extra: null, list: [-0, { value: true, text: "a" }] }),
    ).toEqual([]);
    expect(
      compare(base, { ...base, list: [...base.list].reverse() }),
    ).toMatchObject([{ path: "/field/list", operation: "modified" }]);
    expect(compare({ b: "2", a: null }, { c: null, b: "2" })).toMatchObject([
      { path: "/field/a", operation: "removed" },
      { path: "/field/c", operation: "added" },
    ]);
    expect(() => compare([Infinity], [Infinity])).toThrow("non-finite");
    expect(() => compare({ value: undefined }, { value: undefined })).toThrow();
  });
  it("compares three complete fixtures including a reverted property and withdrawn entity", () => {
    const a = snapshot("fixture:A"),
      b = snapshot("fixture:B"),
      c = snapshot("fixture:C");
    a.groups.hero!.entities = [entity("hero", { damage: 100, nullable: null })];
    b.groups.hero!.entities = [
      entity("hero", { damage: 120, nullable: null, added: null }),
    ];
    c.groups.hero!.entities = [entity("hero", { damage: 100, nullable: null })];
    b.groups.ability!.entities = [entity("temporary", { cooldown: 5 })];
    b.groups.relation!.entities = [
      entity("hero-slot", { target: "temporary", ordinal: 1 }),
    ];
    c.groups.relation!.entities = [
      entity("hero-slot", { target: "existing", ordinal: 2 }),
    ];
    b.groups.mechanism!.entities = [
      entity("new-rule", {
        condition: { talent: true },
        effect: { bonus: 10 },
      }),
    ];
    c.groups.mechanism!.entities = b.groups.mechanism!.entities;
    const ab = compareEntityVersions(a, b),
      bc = compareEntityVersions(b, c),
      ac = compareEntityVersions(a, c);
    expect(ab.status).toBe("changed");
    expect(ab.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityType: "hero",
          path: "/damage",
          before: { status: "value", value: 100 },
          after: { status: "value", value: 120 },
        }),
        expect.objectContaining({
          entityType: "hero",
          path: "/added",
          before: { status: "absent" },
          after: { status: "value", value: null },
        }),
        expect.objectContaining({ category: "mechanism", operation: "added" }),
      ]),
    );
    expect(bc.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityType: "ability",
          operation: "removed",
        }),
        expect.objectContaining({
          category: "relation",
          operation: "modified",
          path: "/target",
        }),
      ]),
    );
    expect(
      ac.changes.some(
        (x) => x.entityType === "hero" || x.entityType === "ability",
      ),
    ).toBe(false);
    expect(
      ac.changes.every((x) => x.beforeSources.length || x.afterSources.length),
    ).toBe(true);
    expect(compareEntityVersions(a, a)).toMatchObject({
      status: "unchanged",
      changes: [],
    });
    expect(compareEntityVersions(a, b)).toEqual(ab);
  });
  it("keeps missing coverage, identity ambiguity and parser upgrades distinct from no change", () => {
    const a = snapshot("A"),
      b = snapshot("B");
    a.groups.unit!.entities = [entity("u", { health: 10 })];
    b.groups.unit = {
      status: "unavailable",
      identityScheme: "unit-fixture",
      entities: [],
      reason: "Pinned source missing",
    };
    expect(compareEntityVersions(a, b)).toMatchObject({
      status: "partial",
      changes: [],
      coverage: expect.arrayContaining([
        expect.objectContaining({
          entityType: "unit",
          status: "incomparable",
          reason: "Pinned source missing",
        }),
      ]),
    });
    b.groups.hero!.identityScheme = "different-source";
    b.implementation.parser = "fixture-v2";
    const diff = compareEntityVersions(a, b);
    expect(diff.implementationChanges).toBeTruthy();
    expect(diff.coverage.find((x) => x.entityType === "hero")?.status).toBe(
      "incomparable",
    );
    expect(
      compareEntityVersions(
        { version: "A", implementation: {}, groups: {} },
        { version: "B", implementation: {}, groups: {} },
      ).status,
    ).toBe("incomparable");
  });
  it("rejects duplicate stable identities and retains unknown fields as review evidence", () => {
    const a = snapshot("A"),
      b = snapshot("B");
    b.groups.source_structure!.entities = [
      {
        ...entity("unknown", { newField: { condition: "opaque" } }),
        review: "Unparsed source",
      },
    ];
    expect(compareEntityVersions(a, b)).toMatchObject({
      status: "partial",
      unresolved: [
        expect.objectContaining({ entityKey: "unknown", sources: evidence }),
      ],
    });
    b.groups.hero!.entities = [entity("same", {}), entity("same", {})];
    expect(() => compareEntityVersions(a, b)).toThrow(
      "Duplicate entity identity",
    );
  });
  it("does not infer additions/deletions from partial map coverage", () => {
    const a = snapshot("A"),
      b = snapshot("B");
    a.groups.map_object!.status = b.groups.map_object!.status = "partial";
    a.groups.map_object!.entities = [
      entity("gone", {}),
      entity("stable", { x: 1 }),
    ];
    b.groups.map_object!.entities = [
      entity("new", {}),
      entity("stable", { x: 2 }),
    ];
    const diff = compareEntityVersions(a, b);
    expect(diff.changes).toHaveLength(1);
    expect(diff.changes[0]).toMatchObject({
      operation: "modified",
      path: "/x",
    });
    expect(diff.unresolved).toHaveLength(2);
  });
});
describe("release URL context", () => {
  it("preserves language, hash, explicit contexts and external links", () => {
    expect(
      withRelease(
        "/heroes/axe?lang=en#stats",
        "c:00000000-0000-0000-0000-000000000001",
      ),
    ).toBe(
      "/heroes/axe?lang=en&release=c%3A00000000-0000-0000-0000-000000000001#stats",
    );
    expect(withRelease("/map?release=m%3AA", "m:B")).toBe("/map?release=m%3AA");
    expect(withRelease("https://example.com", "m:A")).toBe(
      "https://example.com",
    );
    expect(withRelease("#stats", "m:A")).toBe("#stats");
    expect(() => readReleaseParameter(["m:A", "m:B"])).toThrow();
    expect(() => readReleaseParameter("")).toThrow();
    expect(readReleaseParameter("m:7.41f-6944")).toBe("m:7.41f-6944");
  });
});

it("keeps the full byte budget and every change when yielding mid-projection", async () => {
  const from = snapshot("A"),
    to = snapshot("B");
  const entities = Array.from({ length: 417 }, (_, index) =>
    entity(String(index), {
      label: `力量 🧭 ${index}`,
      value: index,
      active: false,
      secondary: null,
    }),
  );
  from.groups.hero!.entities = entities;
  to.groups.hero!.entities = entities.map((row, i) =>
    i % 37 === 0 ? entity(row.key, { ...row.fields, value: i + 1 }) : row,
  );
  const compare = compareEntityVersionBatches(from, to);
  let step = compare.next(),
    pauses = 0;
  while (!step.done) {
    pauses++;
    step = compare.next();
  }
  expect(pauses).toBeGreaterThan(1);
  expect(step.value).toEqual(compareEntityVersions(from, to));
  expect(step.value.changes).toHaveLength(12);
  for (const length of [0, 1, 127, 128, 129, 256, 417]) {
    const rows = entities.slice(0, length);
    let batches = 0;
    const bytes = await arrayContentBytes(rows, async () => {
      batches++;
    });
    expect(batches).toBe(Math.ceil(length / 128));
    expect(2 + bytes).toBe(Buffer.byteLength(JSON.stringify(rows)));
    expect(2 + (await arrayContentBytes(rows))).toBe(
      Buffer.byteLength(JSON.stringify(rows)),
    );
  }
  const attributes = Array.from({ length: 132 }, (_, i) => ({
    id: `力量${i}`,
    relations: entities.slice(0, [0, 1, 32, 33, 128, 417][i % 6]),
  }));
  expect(2 + (await attributeEntryBytes(attributes))).toBe(
    Buffer.byteLength(JSON.stringify(attributes)),
  );
  from.groups.hero!.entities = [entity("a", { value: Infinity })];
  to.groups.hero!.entities = [entity("a", { value: Infinity })];
  expect(() => compareEntityVersions(from, to)).toThrow("non-finite");
});
