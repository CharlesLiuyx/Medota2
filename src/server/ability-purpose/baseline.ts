import { compareEntityVersions } from "@/domain/entity-version-diff";
import { canonicalJsonSha256 as digest } from "@/lib/hash";
import type { PurposeIndex } from "@/data/ability-purposes/definitions";
import {
  REVIEW_ACTIONS,
  type BaselineReview,
  type UpdateInputs,
} from "@/data/ability-purposes/reviews/types";
import { changedAbility, buildDependencies } from "./dependencies";
import { fieldFact } from "./queue";
import type { ReviewSnapshot } from "./snapshot";
import { indexDigest } from "@/data/ability-purposes";

/** Reproduce the frozen v0.2 candidate population. This scope is never used for new releases. */
export function checkBaseline(
  baseline: BaselineReview,
  previous: ReviewSnapshot | null,
  snapshot: ReviewSnapshot,
  index: PurposeIndex,
  inputs?: UpdateInputs,
) {
  const issues: string[] = [];
  if (
    baseline.catalog !== snapshot.identity.datasetVersionId ||
    baseline.base !== (previous?.identity.datasetVersionId ?? null) ||
    baseline.identitySha256 !== digest(snapshot.identity)
  )
    issues.push("审阅目录的来源身份变化");
  if (baseline.indexSha256 !== indexDigest(index))
    issues.push("已审作用索引变化，需登记修订");
  const fields = (
    previous
      ? compareEntityVersions(previous.catalog, snapshot.catalog).changes
      : []
  ).filter((c) => !!changedAbility(c));
  if (digest(fields.map(fieldFact)) !== baseline.fieldsSha256)
    issues.push("技能字段发生漂移");
  const counts = new Map<string, number>();
  for (const field of fields) {
    const id = changedAbility(field)!;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const names = new Set<string>(),
    notes = new Map<string, string>();
  let notesOnly = 0,
    dependenciesOnly = 0;
  for (const [
    ,
    name,
    action,
    reason,
    ,
    ,
    count,
    pointers,
    deps,
  ] of baseline.rows) {
    if (
      names.has(name) ||
      !REVIEW_ACTIONS.includes(action) ||
      action === "暂缓" ||
      !reason.trim()
    )
      issues.push(`无有效审阅 ${name}`);
    if ((counts.get(name) ?? 0) !== count) issues.push(`字段数不符 ${name}`);
    if (!count) {
      if (pointers.length) notesOnly++;
      else if (deps.length) dependenciesOnly++;
      else issues.push(`缺少审阅依据 ${name}`);
    }
    for (const pointer of pointers) {
      if (notes.has(pointer)) issues.push(`公告重复 ${pointer}`);
      notes.set(pointer, name);
    }
    names.add(name);
    counts.delete(name);
  }
  if (counts.size) issues.push(`遗漏了 ${counts.size} 个有字段变化的技能`);
  if (inputs && previous) {
    const source = inputs.sources.find(
      (s) => s.sha256 === baseline.source?.sha256,
    );
    if (
      !source ||
      source.url !== baseline.source?.url ||
      source.patch !== snapshot.identity.patch ||
      source.entries.filter(([, owner]) => owner !== "heading").length !==
        baseline.source?.total
    )
      issues.push("原公告身份或总条目数不符");
    else {
      const graph = buildDependencies([[snapshot.catalog, index]], []);
      const direct = source.entries.filter(([, owner]) =>
        owner.startsWith("ability-id:"),
      );
      if (direct.length !== notes.size) issues.push("技能公告总数不符");
      for (const [pointer, owner] of direct) {
        const resolved = graph.get(owner);
        if (
          resolved?.size !== 1 ||
          !resolved.has(`ability:${notes.get(pointer)}`)
        )
          issues.push(`公告身份不符 ${pointer}`);
      }
    }
  }
  const countsByAction = Object.fromEntries(
    REVIEW_ACTIONS.map((action) => [
      action,
      baseline.rows.filter((row) => row[2] === action).length,
    ]),
  );
  return {
    issues,
    summary: {
      groups: names.size,
      fields: fields.length,
      notes: notes.size,
      notesOnly,
      dependenciesOnly,
      actions: countsByAction,
    },
  };
}
