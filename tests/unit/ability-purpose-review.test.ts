import { gzipSync } from "node:zlib";
import { describe, it, expect } from "vitest";
import { applyChanges } from "@/data/ability-purposes/definitions";
import { BASELINE_REVIEWS } from "@/data/ability-purposes/reviews/baseline";
import type {
  PurposeReview,
  UpdateInputs,
} from "@/data/ability-purposes/reviews/types";
import type { EntityCoverage } from "@/domain/entity-version-diff";
import { sha256 } from "@/lib/hash";
import { mapNotices } from "@/server/ability-purpose/notices";
import {
  checkReview,
  draftPurposeReview,
} from "@/server/ability-purpose/queue";
import {
  buildDependencies,
  propagateEvidence,
} from "@/server/ability-purpose/dependencies";
import type { ReviewSnapshot } from "@/server/ability-purpose/snapshot";
import { validatePurposeIndex } from "@/server/ability-purpose/validate";

function group(
  entities: Record<string, Record<string, unknown>>,
): EntityCoverage {
  return {
    status: "complete",
    reason: null,
    identityScheme: "test",
    entities: Object.entries(entities).map(([key, fields]) => ({
      key,
      fields,
      sources: [],
    })),
  };
}

function snapshot(id: string): ReviewSnapshot {
  return {
    identity: {
      datasetVersionId: id,
      clientVersion: id,
      sourceRepository: "source",
      sourceCommit: "commit" + id,
      assetDatasetVersionId: id,
      importerVersion: "2",
      schemaVersion: "1",
      semanticSha256: sha256(id),
      steamSha256: sha256(id),
      itemSha256: sha256(id),
      unitSha256: sha256(id),
      patch: "7.42a",
    },
    catalog: {
      version: "c:" + id,
      implementation: { projection: "test" },
      groups: {
        hero: group({ hero_x: { hero_id: 10 } }),
        ability: group({
          spell: { catalog_status: "current", max_level: 2, damage: "12 23" },
        }),
        relation: group({
          "hero-ability:10:loadout:1:spell": {
            hero_id: 10,
            relation_kind: "loadout",
            ability_internal_name: "spell",
          },
          "ability-id:spell:120": { internal_name: "spell", ability_id: 120 },
        }),
        facet: group({}),
      },
    },
    items: new Map(),
  };
}
const index = applyChanges(new Map(), {
  spell: {
    tags: ["hit"],
    strength: {
      damage: { field: "AbilityDamage", values: [12, 23], hit: "impact" },
    },
  },
});
const silent: UpdateInputs = {
  sources: [],
  noAnnouncement: "Fixture has no public notes",
  links: [],
};
const notes = Buffer.from(
  JSON.stringify({
    success: true,
    patch_number: "7.42a",
    heroes: [
      {
        hero_id: 10,
        abilities: [
          {
            ability_id: 120,
            notes: [
              { note: "one" },
              { note: "two", info: [{ note: "detail" }] },
            ],
          },
        ],
      },
    ],
    general_notes: [{ title: "Rules", notes: [{ note: "buildings" }] }],
  }),
);
const descriptor = {
  url: "https://example.org/patch",
  sha256: sha256(notes),
  kind: "patch",
} as const;
const source = mapNotices(notes, descriptor);

function submitted(draft: PurposeReview) {
  const copy = structuredClone(draft);
  copy.reviewer = "Test fixture";
  copy.reviewedAt = "2026-12-19T00:00:00Z";
  for (const task of Object.values(copy.tasks))
    for (const d of task.decisions) {
      d.action = "重标";
      d.reason = "Test decision for " + d.part;
    }
  return copy;
}

describe("frozen 839 decisions", () => {
  it("accounts for all field, announcement and dependency evidence exactly once", () => {
    const rows = BASELINE_REVIEWS.flatMap((v) => v.rows);
    expect(rows.map((row) => row[0]).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 839 }, (_, k) => k + 1),
    );
    expect(BASELINE_REVIEWS.map((v) => v.rows.length)).toEqual([
      0, 78, 654, 107,
    ]);
    for (const review of BASELINE_REVIEWS) {
      expect(new Set(review.rows.map((row) => row[1])).size).toBe(
        review.rows.length,
      );
      const pointers = review.rows.flatMap((row) => row[7]);
      expect(new Set(pointers).size).toBe(pointers.length);
    }
    expect(rows.reduce((n, r) => n + r[6], 0)).toBe(5033);
    expect(rows.flatMap((r) => r[7])).toHaveLength(755);
    expect(rows.filter((r) => !r[6] && r[7].length)).toHaveLength(9);
    expect(
      rows.filter((r) => !r[6] && !r[7].length && r[8].length),
    ).toHaveLength(6);
    expect(rows.filter((r) => !r[3].trim() || r[2] === "暂缓")).toEqual([]);
    expect(
      ["重算", "重标", "新增", "沿用", "退出", "无关"].map(
        (a) => rows.filter((r) => r[2] === a).length,
      ),
    ).toEqual([322, 278, 80, 64, 45, 50]);
  });
});

describe("per-update review", () => {
  it("pins nested and supplemental lines independently, without treating headings as body text", () => {
    expect(mapNotices(gzipSync(notes), descriptor)).toEqual(source);
    expect(source.entries.map(([, owner]) => owner)).toEqual([
      "ability-id:120",
      "ability-id:120",
      "ability-id:120",
      "heading",
      "rules",
    ]);
    expect(() => mapNotices(Buffer.from("changed"), descriptor)).toThrow(
      "摘要",
    );
    const bad = Buffer.from(
      JSON.stringify({ patch_number: "7.42a", success: false }),
    );
    expect(() =>
      mapNotices(bad, { ...descriptor, sha256: sha256(bad) }),
    ).toThrow("响应失败");
    const supplement = Buffer.from(
      JSON.stringify({
        patch_number: "7.42a",
        entries: [{ subject: "ability:spell", note: "follow-up" }],
      }),
    );
    const extra = mapNotices(supplement, {
      ...descriptor,
      kind: "supplement",
      sha256: sha256(supplement),
    });
    expect(extra.entries[0].slice(0, 2)).toEqual([
      "/entries/0",
      "ability:spell",
    ]);
  });

  it("keeps evidence for an unchanged skill reached through changed global rules, old links and cycles", () => {
    const before = snapshot("first"),
      after = snapshot("last");
    const previous = applyChanges(index, {
      spell: {
        tags: ["hit"],
        facets: ["a", "b"],
        branches: [{ requires: ["facet:a", "shard"], tags: ["slow"] }],
      },
      end: { parent: "spell" },
      old: { tags: ["slow"], needs: "spell" },
    });
    before.catalog.groups.facet = group({
      "10:a": { hero_id: 10, facet_key: "a", deprecated: false },
      "10:b": { hero_id: 10, facet_key: "b", deprecated: false },
    });
    before.catalog.groups.unit = group({
      bear: { summonAbility: "spell", abilities: ["claw"] },
    });
    const current = applyChanges(index, {
      other: {
        tags: ["heal"],
        events: [{ target: "ally", tags: ["heal"], phase: "hit" }],
      },
    });
    const draft = draftPurposeReview(before, after, previous, current, silent);
    expect(draft.tasks["rule:all"].evidence).toContain(
      "system:facet-availability",
    );
    expect(
      draft.tasks["ability:spell"].decisions.some((d) =>
        d.part.startsWith("branch/facet:a/shard"),
      ),
    ).toBe(true);
    expect(draft.tasks["ability:other"].evidence).toContain("via:rule:all");
    expect(draft.tasks["ability:old"].evidence).toContain("via:ability:spell");
    expect(draft.tasks["ability:end"].evidence).toContain("via:ability:spell");
    const graph = buildDependencies(
      [
        [before.catalog, previous],
        [after.catalog, current],
      ],
      [],
    );
    const evidence = new Map([["ability:claw", new Set(["attack"])]]);
    propagateEvidence(evidence, graph);
    expect(evidence.get("ability:spell")).toContain("via:unit:bear");
    expect(evidence.get("ability:end")).toContain("via:ability:spell");
    expect(evidence.get("ability:old")).toContain("via:ability:spell");
    expect(evidence.size).toBe(5);
  });

  it("requires real targets and one decision per body line, including global notices", () => {
    const before = snapshot("first"),
      after = snapshot("last");
    const pointer = "notice:" + source.sha256 + "#/general_notes/0/notes/0";
    const run = (links: UpdateInputs["links"]) =>
      draftPurposeReview(before, after, index, index, {
        sources: [source],
        links,
      });
    const raw = run([]);
    expect(
      raw.tasks["ability:spell"].decisions.filter((d) =>
        d.part.startsWith("note/"),
      ),
    ).toHaveLength(3);
    expect(checkReview(raw, submitted(raw), "7.42a")).toContain(
      "需指明受影响的技能或规则 " + pointer,
    );
    const broken = run([{ from: pointer, to: "ability:typo", reason: "typo" }]);
    expect(checkReview(broken, submitted(broken), "7.42a").join()).toContain(
      "未核实的关联",
    );
    const linked = run([
      {
        from: pointer,
        to: "rule:strength",
        reason: "Re-evaluate direct damage.",
      },
    ]);
    expect(linked.tasks["ability:spell"].evidence).toContain(
      "via:rule:strength",
    );
    const result = submitted(linked);
    expect(checkReview(linked, result, "7.42a")).toEqual([]);
    expect(checkReview(linked, result, "7.42")).not.toEqual([]);
    expect(checkReview(linked, submitted(raw), "7.42a").join()).toContain(
      "复核来源改变",
    );
  });

  it("rejects partial, stale, ambiguous and blank reviews even on an unannounced build", () => {
    const before = snapshot("old"),
      after = snapshot("new");
    after.catalog.groups.ability!.entities[0].fields.damage = "12 24";
    after.items.set("item_aghanims_shard", "new");
    const next = applyChanges(index, {
      spell: {
        tags: ["hit"],
        branches: [{ tags: ["heal"], requires: ["shard"] }],
      },
    });
    const draft = draftPurposeReview(before, after, index, next, silent);
    expect(draft.tasks["ability:spell"].evidence).toContain("via:shard");
    expect(checkReview(draft, draft, "7.42a").join()).toContain("待审");
    const prior = submitted(draft);
    expect(checkReview(draft, prior, "7.42a")).toEqual([]);
    const invalid = (fn: (edit: PurposeReview) => void) => {
      const edit = structuredClone(prior);
      fn(edit);
      expect(checkReview(draft, edit, "7.42a").length).toBeGreaterThan(0);
    };
    invalid((r) => {
      delete r.tasks["ability:spell"];
    });
    invalid((r) => {
      r.tasks.unknown = r.tasks.coverage;
    });
    invalid((r) => {
      r.tasks.coverage.decisions[0].action = "暂缓";
    });
    invalid((r) => {
      r.tasks.coverage.decisions[0].reason = "";
    });
    invalid((r) => {
      r.tasks["ability:spell"].decisions.pop();
    });
    invalid((r) => {
      r.tasks["ability:spell"].decisions.forEach((d) => (d.action = "沿用"));
    });
    invalid((r) => {
      r.tasks["ability:spell"].evidence.pop();
    });
    invalid((r) => {
      r.previousIndexSha256 = "different";
    });
    after.catalog.groups.ability!.entities[0].fields.damage = "12 25";
    const changed = draftPurposeReview(before, after, index, next, silent);
    expect(checkReview(changed, prior, "7.42a").join()).toContain(
      "evidenceSha256",
    );
    const none = draftPurposeReview(before, after, index, undefined, {
      sources: [],
      links: [],
    });
    expect(checkReview(none, submitted(none), "7.42a").join()).toContain(
      "缺公告",
    );
  });

  it("requires fresh raw numbers, valid grants and a complete set of active options", () => {
    const { catalog } = snapshot("new");
    expect(validatePurposeIndex(catalog, index)).toEqual([]);
    const row = catalog.groups.ability!.entities[0].fields;
    row.damage = "12 24";
    row.is_granted_by_scepter = true;
    expect(validatePurposeIndex(catalog, index).join()).toContain("神杖");
    expect(validatePurposeIndex(catalog, index).join()).toContain(
      "AbilityDamage",
    );
    row.damage = "12 23";
    row.is_granted_by_scepter = false;
    catalog.groups.facet = group({
      "10:a": { hero_id: 10, facet_key: "a", deprecated: false },
      "10:b": { hero_id: 10, facet_key: "b", deprecated: false },
    });
    const incomplete = applyChanges(index, {
      spell: { tags: ["hit"], facets: ["a"] },
    });
    expect(validatePurposeIndex(catalog, incomplete).join()).toContain("命石");
    const complete = applyChanges(index, {
      spell: {
        tags: ["hit"],
        facets: ["a", "b"],
        facetNames: { a: "First", b: "Second" },
        branches: [{ requires: ["facet:a"], tags: ["slow"] }],
      },
    });
    expect(validatePurposeIndex(catalog, complete)).toEqual([]);
    catalog.groups.facet = group({});
    expect(validatePurposeIndex(catalog, complete).join()).toContain("命石");
    expect(validatePurposeIndex(catalog, new Map()).join()).toContain(
      "缺少新版本",
    );
  });
});
