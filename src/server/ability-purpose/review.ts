import {
  getPurposeIndex,
  getDraftPurposeIndex,
  PURPOSE_RELEASES,
} from "@/data/ability-purposes";
import { BASELINE_REVIEWS } from "@/data/ability-purposes/reviews/baseline";
import { REVIEWED_UPDATES } from "@/data/ability-purposes/reviews";
import type {
  PurposeReview,
  UpdateInputs,
} from "@/data/ability-purposes/reviews/types";
import type { VerifiedReadSnapshot } from "../environment/contract";
import { checkBaseline } from "./baseline";
import { checkReview, draftPurposeReview } from "./queue";
import { readReviewSnapshot } from "./snapshot";
import { validatePurposeIndex } from "./validate";

export function reviewCommand(catalogId: string) {
  return `pnpm data:review:ability-purposes --candidate ${catalogId}`;
}

export async function inspectPurposeReview(
  db: VerifiedReadSnapshot,
  catalogId: string,
  options: {
    base?: string;
    inputs?: UpdateInputs;
    submission?: PurposeReview;
    draft?: boolean;
  } = {},
) {
  const releaseIndex = PURPOSE_RELEASES.findIndex(
    (r) => r.datasetVersionId === catalogId,
  );
  const registered = PURPOSE_RELEASES[releaseIndex];
  const baseline = BASELINE_REVIEWS.find((r) => r.catalog === catalogId);
  const saved = REVIEWED_UPDATES.filter((r) => r.catalog === catalogId);
  const submitted = options.submission ?? saved[0];
  const expected =
    releaseIndex < 0
      ? PURPOSE_RELEASES.at(-1)
      : PURPOSE_RELEASES[releaseIndex - 1];
  const base = options.base ?? expected?.datasetVersionId;
  const current = await readReviewSnapshot(db, catalogId);
  const index = getDraftPurposeIndex(current.identity);
  const issues = index
    ? validatePurposeIndex(current.catalog, index)
    : ["目标目录尚未登记技能作用"];
  if (
    !current.identity.patch ||
    !current.identity.itemSha256 ||
    !current.identity.unitSha256
  )
    issues.push("缺少补丁、单位或物品的固定来源");
  if (registered && registered.patch !== current.identity.patch)
    issues.push("补丁声明与技能作用不符");
  if (registered && base !== expected?.datasetVersionId)
    issues.push("与增量索引的前一版本不符");
  if (base === catalogId) throw Error("基线和目标目录不能相同");
  if (saved.length > 1 || (baseline && saved.length))
    issues.push("同一目标存在重复的审阅登记");
  const previous = base ? await readReviewSnapshot(db, base) : null;
  const prior = previous && getPurposeIndex(previous.identity);
  const counts = {
    active: index
      ? [...index.values()].filter((v) => v.status === "active").length
      : 0,
    unverified: index
      ? [...index.values()].filter((v) => v.status === "unverified").length
      : 0,
  };
  let summary: object | undefined;
  let draft: PurposeReview | undefined;
  if (
    previous &&
    (!prior ||
      !previous.identity.patch ||
      !previous.identity.itemSha256 ||
      !previous.identity.unitSha256)
  )
    issues.push("前版作用或固定来源不可用");
  const seed = baseline && index && !options.draft && !options.submission;
  if (seed) {
    const verified = checkBaseline(
      baseline,
      previous,
      current,
      index,
      options.inputs,
    );
    issues.push(...verified.issues);
    summary = verified.summary;
  } else if (previous && prior) {
    draft = draftPurposeReview(
      previous,
      current,
      prior,
      index,
      options.inputs ?? submitted?.inputs ?? { sources: [], links: [] },
    );
    summary = {
      groups: Object.keys(draft.tasks).length,
      conclusions: Object.values(draft.tasks).reduce(
        (n, t) => n + t.decisions.length,
        0,
      ),
      notices: draft.inputs.sources.reduce((n, s) => n + s.entries.length, 0),
    };
    if (!submitted) issues.push("尚未登记逐条审阅结论");
    else issues.push(...checkReview(draft, submitted, current.identity.patch));
  } else issues.push("缺少可重放的审阅基线");
  return {
    draft,
    summary: {
      catalogId,
      base: base ?? null,
      build: current.identity.clientVersion,
      patch: current.identity.patch,
      ready: issues.length === 0,
      registered: !!seed || !!saved.length,
      counts,
      review: summary,
      issueCount: issues.length,
      problems: issues,
      command: reviewCommand(catalogId),
    },
  };
}

/** No file-path overrides or ad hoc inputs are accepted at the promotion gate. */
export async function inspectPublishedPurposes(
  db: VerifiedReadSnapshot,
  catalogId: string,
) {
  if (
    !BASELINE_REVIEWS.some((r) => r.catalog === catalogId) &&
    !REVIEWED_UPDATES.some((r) => r.catalog === catalogId)
  )
    return {
      ready: false,
      problems: [`技能作用尚未审阅。运行 ${reviewCommand(catalogId)}`],
    };
  const { summary } = await inspectPurposeReview(db, catalogId);
  return summary;
}
