export const REVIEW_ACTIONS = [
  "沿用",
  "重算",
  "重标",
  "新增",
  "退出",
  "无关",
  "暂缓",
] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export interface BaselineReview {
  catalog: string;
  base: string | null;
  identitySha256: string;
  indexSha256: string;
  fieldsSha256: string;
  source: { url: string; sha256: string; total: number } | null;
  // The field count refers to the ordered, replayable entity diff for this ability.
  rows: readonly (readonly [
    sequence: number,
    ability: string,
    action: ReviewAction,
    reason: string,
    before: string,
    after: string,
    fields: number,
    notes: readonly string[],
    dependencies: readonly string[],
  ])[];
}

export type UpdateSource = {
  kind: "patch" | "supplement";
  url: string;
  sha256: string;
  patch: string;
  entries: Array<[pointer: string, subject: string, digest: string]>;
};
export interface UpdateInputs {
  sources: UpdateSource[];
  /** Required if the endpoint has no announcement. */
  noAnnouncement?: string;
  /** Explicit links for global changes, identity splits, merges and non-KV mechanics. */
  links: Array<{ from: string; to: string; reason: string }>;
}

export interface ReviewTask {
  fingerprint: string;
  /** Direct fields, announcement pointers and dependencies, with stable ordering. */
  evidence: string[];
  decisions: Array<{
    part: string;
    action: ReviewAction | null;
    reason: string;
  }>;
}
export interface PurposeReview {
  schema: "ability-purpose-review/1";
  catalog: string;
  base: string;
  identitySha256: string;
  indexSha256: string | null;
  previousIndexSha256: string;
  revisionSha256: string;
  evidenceSha256: string;
  inputs: UpdateInputs;
  tasks: Record<string, ReviewTask>;
  reviewer: string;
  reviewedAt: string;
}
