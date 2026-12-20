import type { PurposeIndex } from "@/data/ability-purposes/definitions";
import {
  REVIEW_ACTIONS,
  type PurposeReview,
  type ReviewTask,
  type UpdateInputs,
} from "@/data/ability-purposes/reviews/types";
import {
  PURPOSE_REVISION,
  PURPOSE_ROLES,
  PURPOSE_TAGS,
  PURPOSE_PATHS,
} from "@/domain/ability-purpose/taxonomy";
import { STRENGTH_METRICS } from "@/domain/ability-purpose/strength";
import {
  compareEntityVersions,
  type EntityVersionChange,
} from "@/domain/entity-version-diff";
import { canonicalJsonSha256 as digest } from "@/lib/hash";
import {
  buildDependencies,
  changeSubject,
  propagateEvidence,
  reviewSubjects,
} from "./dependencies";
import { indexDigest } from "@/data/ability-purposes";
import type { ReviewSnapshot } from "./snapshot";

export const revisionDigest = digest({
  revision: PURPOSE_REVISION,
  roles: PURPOSE_ROLES,
  tags: PURPOSE_TAGS,
  paths: PURPOSE_PATHS,
  metrics: STRENGTH_METRICS,
});

export function fieldFact(c: EntityVersionChange) {
  return [
    c.entityType,
    c.entityKey,
    c.path,
    c.operation,
    digest([c.before, c.after]),
  ];
}

function affectedParts(
  key: string,
  before: PurposeIndex,
  after: PurposeIndex | undefined,
  refs: string[],
) {
  const notes = refs
    .filter((ref) => /^[0-9a-f]{64}#\//u.test(ref))
    .map((ref) => "note/" + ref);
  if (!key.startsWith("ability:")) return ["scope", ...notes];
  const id = key.slice(8);
  const parts = new Set([
    "identity",
    "access",
    "main",
    "effects",
    "paths",
    "metrics",
    ...notes,
  ]);
  for (const entry of [before.get(id), after?.get(id)]) {
    if (entry?.status !== "active") continue;
    for (const branch of entry.branches ?? []) {
      parts.add(
        [
          "branch",
          ...(branch.requires ?? []),
          ...(branch.excludes ?? []).map((k) => `!${k}`),
          branch.target ?? "any",
          digest(branch).slice(0, 12),
        ].join("/"),
      );
    }
    for (const event of entry.events ?? [])
      parts.add(
        [
          "event",
          event.target,
          event.phase,
          ...(event.requires ?? []),
          digest(event).slice(0, 12),
        ].join("/"),
      );
  }
  return [...parts];
}

export function draftPurposeReview(
  before: ReviewSnapshot,
  after: ReviewSnapshot,
  prior: PurposeIndex,
  current: PurposeIndex | undefined,
  inputs: UpdateInputs,
): PurposeReview {
  const diff = compareEntityVersions(before.catalog, after.catalog);
  const evidence = new Map<string, Set<string>>();
  const add = (key: string, ref: string) => {
    if (!evidence.has(key)) evidence.set(key, new Set());
    evidence.get(key)!.add(ref);
  };
  const endpoints: [ReviewSnapshot["catalog"], PurposeIndex][] = [
    [before.catalog, prior],
    [after.catalog, current ?? new Map()],
  ];
  const known = reviewSubjects(endpoints);
  const graph = buildDependencies(endpoints, inputs.links);
  for (const { from, to } of inputs.links) {
    if (!known.has(to)) add("coverage", `invalid-link:${from} → ${to}`);
  }
  for (const change of diff.changes) {
    const owner = changeSubject(change);
    add(
      owner,
      `field:${change.entityType}:${change.entityKey}${change.path}:${change.operation}`,
    );
    if (change.entityKey.startsWith("ability-id:")) {
      // A recycled number cannot establish semantic continuity.
      add(
        `ability-id:${change.entityKey.split(":").at(-1)}`,
        `mapping:${owner}`,
      );
    }
    if (
      change.entityType === "facet" ||
      change.entityKey.startsWith("facet-ability:")
    )
      add("rule:facets", `option:${owner}`);
  }
  const facets = (snapshot: ReviewSnapshot) =>
    (snapshot.catalog.groups.facet?.entities ?? []).some(
      (e) => e.fields.deprecated === false,
    );
  if (facets(before) !== facets(after))
    add("rule:all", "system:facet-availability");
  const items = [];
  for (const key of [
    ...new Set([...before.items.keys(), ...after.items.keys()]),
  ].sort()) {
    if (before.items.get(key) === after.items.get(key)) continue;
    items.push([
      key,
      before.items.get(key) ?? null,
      after.items.get(key) ?? null,
    ]);
    add(`item:${key}`, "item:definition");
    if (key.includes("aghanim") || key.includes("ultimate_scepter"))
      add(key.includes("shard") ? "shard" : "scepter", `item:${key}`);
  }
  // Reopen changed/missing coverage. Repeated identical unknowns stay visible as a digest.
  const unresolved = diff.unresolved.map((u) => [
    u.entityType,
    u.entityKey,
    u.reason,
  ]);
  const unknown = new Map<string, Set<string>>();
  for (const u of diff.unresolved) {
    const ref = JSON.stringify([u.entityType, u.entityKey, u.reason]);
    if (!unknown.has(ref)) unknown.set(ref, new Set());
    for (const source of u.sources)
      if (source.commit) unknown.get(ref)!.add(source.commit);
  }
  for (const [ref, commits] of unknown) {
    if (
      commits.has(before.identity.sourceCommit) &&
      commits.has(after.identity.sourceCommit)
    )
      continue;
    const [kind, id] = JSON.parse(ref) as [string, string];
    add(`unresolved:${kind}:${id}`, ref);
  }
  add("coverage", `unresolved:${unknown.size}`);
  add("coverage", "map:review-external-rules");
  if (diff.implementationChanges) add("coverage", "implementation");
  for (const { entityType, status } of diff.coverage)
    if (status !== "comparable") add("coverage", `${entityType}:${status}`);
  for (const source of inputs.sources) {
    for (const [path, owner] of source.entries) {
      const ref = `${source.sha256}#${path}`;
      if (owner === "heading") {
        add("coverage", ref);
        continue;
      }
      if (owner.startsWith("ability-id:") && graph.get(owner)?.size === 1) {
        add([...graph.get(owner)!][0], ref);
      } else if (!known.has(owner)) {
        const subject = `notice:${ref}`;
        add(subject, owner);
        if (owner.startsWith("ability-id:")) add(owner, `ambiguous:${ref}`);
      } else add(owner, ref);
    }
  }
  if (current)
    for (const id of new Set([...prior.keys(), ...current.keys()])) {
      const prev = prior.get(id) ?? null,
        next = current.get(id) ?? null;
      if (digest(prev) !== digest(next)) add(`ability:${id}`, "annotation");
    }
  propagateEvidence(evidence, graph);
  const tasks: Record<string, ReviewTask> = {};
  for (const key of [...evidence.keys()].sort()) {
    const refs = [...evidence.get(key)!].sort();
    const parts = affectedParts(key, prior, current, refs);
    tasks[key] = {
      fingerprint: digest([key, refs, parts]),
      evidence: refs,
      decisions: parts.map((part) => ({ part, action: null, reason: "" })),
    };
  }
  return {
    schema: "ability-purpose-review/1",
    catalog: after.identity.datasetVersionId,
    base: before.identity.datasetVersionId,
    identitySha256: digest([before.identity, after.identity]),
    indexSha256: current ? indexDigest(current) : null,
    previousIndexSha256: indexDigest(prior),
    revisionSha256: revisionDigest,
    evidenceSha256: digest([
      diff.diffVersion,
      diff.changes.map(fieldFact),
      diff.coverage,
      unresolved,
      items,
      inputs,
    ]),
    inputs,
    tasks,
    reviewer: "",
    reviewedAt: "",
  };
}

export function checkReview(
  draft: PurposeReview,
  submitted: PurposeReview,
  patch: string | null,
) {
  const issues: string[] = [];
  for (const key of [
    "schema",
    "catalog",
    "base",
    "identitySha256",
    "indexSha256",
    "previousIndexSha256",
    "revisionSha256",
    "evidenceSha256",
  ] as const)
    if (draft[key] !== submitted[key]) issues.push(`审阅已过期 ${key}`);
  if (!draft.indexSha256) issues.push("尚未登记目标版本的作用索引");
  if (
    !submitted.reviewer?.trim() ||
    !Number.isFinite(Date.parse(submitted.reviewedAt))
  )
    issues.push("缺少审阅人或审阅时间");
  const { sources, noAnnouncement, links } = draft.inputs;
  if (digest(draft.inputs) !== digest(submitted.inputs))
    issues.push("复核来源改变");
  if (!sources.length && !noAnnouncement?.trim())
    issues.push("缺公告或无公告依据");
  if (sources.length && noAnnouncement) issues.push("公告登记冲突");
  const seen = new Set<string>();
  for (const source of sources) {
    if (
      source.patch !== patch ||
      !/^https:\/\//u.test(source.url) ||
      !/^[0-9a-f]{64}$/u.test(source.sha256) ||
      seen.has(source.sha256) ||
      !source.entries.some(([, subject]) => subject !== "heading")
    )
      issues.push(`公告补丁、摘要、条目或来源无效 ${source.url}`);
    seen.add(source.sha256);
    const pointers = new Set<string>();
    for (const [locator, owner, hash] of source.entries) {
      if (
        !locator.startsWith("/") ||
        !owner.trim() ||
        pointers.has(locator) ||
        !/^[0-9a-f]{64}$/u.test(hash)
      )
        issues.push(`公告定位无效 ${locator}`);
      pointers.add(locator);
    }
  }
  const pairs = new Set<string>();
  for (const { from, to, reason } of links) {
    const pair = `${from} → ${to}`;
    if (
      !Object.hasOwn(draft.tasks, from) ||
      !Object.hasOwn(draft.tasks, to) ||
      from === to ||
      !reason.trim() ||
      draft.tasks.coverage.evidence.includes("invalid-link:" + pair) ||
      pairs.has(pair)
    )
      issues.push(`未核实的关联 ${pair}`);
    pairs.add(pair);
  }
  for (const key of Object.keys(submitted.tasks))
    if (!Object.hasOwn(draft.tasks, key)) issues.push(`多余记录 ${key}`);
  for (const [key, task] of Object.entries(draft.tasks)) {
    const row = submitted.tasks[key];
    if (
      !row ||
      task.fingerprint !== row.fingerprint ||
      digest(task.evidence) !== digest(row.evidence) ||
      digest(task.decisions.map((d) => d.part)) !==
        digest(row.decisions.map((d) => d.part))
    ) {
      issues.push(`缺少结论或依据漂移 ${key}`);
      continue;
    }
    for (const { part, action, reason } of row.decisions) {
      if (
        !action ||
        !REVIEW_ACTIONS.includes(action) ||
        action === "暂缓" ||
        !reason?.trim()
      )
        issues.push(`待审 ${key} / ${part}`);
      else if (
        (key.startsWith("notice:") || key.startsWith("ability-id:")) &&
        action !== "无关" &&
        !links.some((l) => l.from === key)
      )
        issues.push(`需指明受影响的技能或规则 ${key}`);
    }
    if (
      row.evidence.includes("annotation") &&
      row.decisions.every((d) => d.action === "沿用" || d.action === "无关")
    )
      issues.push(`标注有改动但未逐项说明 ${key}`);
  }
  return issues;
}
