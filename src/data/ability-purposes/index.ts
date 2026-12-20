import type { ScenarioVersion } from "@/domain/ability-purpose/benchmark";
import { changes6918 } from "./6918";
import { changes6944 } from "./6944";
import { changes6993 } from "./6993";
import { changes7028 } from "./7028";
import { BASELINE_REVIEWS } from "./reviews/baseline";
import { REVIEWED_UPDATES } from "./reviews";
import { canonicalJsonSha256 } from "@/lib/hash";
import {
  applyChanges,
  type PurposeChanges,
  type PurposeIndex,
} from "./definitions";

export interface PurposeRelease {
  datasetVersionId: string;
  sourceCommit: string;
  clientVersion: string;
  patch: string;
  changes: PurposeChanges;
  /** Opt in only after checking the cast formulas and comparison axes for this release. */
  calculations?: "base-v1";
  /** Independently reviewed conditional outcomes at the release above. */
  benchmark?: ScenarioVersion;
}

// A second catalog under the same patch or build must be reviewed separately.
export const PURPOSE_RELEASES: readonly PurposeRelease[] = [
  {
    datasetVersionId: "3afd349f-9081-4c11-9c0d-8be765137ec9",
    sourceCommit: "991daaf6fc24b08445209d9ce8767e145bab107e",
    clientVersion: "6918",
    patch: "7.41e",
    changes: changes6918,
    calculations: "base-v1",
    benchmark: "7.41",
  },
  {
    datasetVersionId: "ff83d8f6-f828-4a50-a2d4-42f59624e671",
    sourceCommit: "f4c45719314754567cb4ef4fe343bbc790a311f4",
    clientVersion: "6944",
    patch: "7.41f",
    changes: changes6944,
    calculations: "base-v1",
    benchmark: "7.41",
  },
  {
    datasetVersionId: "5c62cf61-c6ba-499a-94d2-09cfec843a1b",
    sourceCommit: "47ab4b4723943136c3075817ad145750332b8879",
    clientVersion: "6993",
    patch: "7.42",
    changes: changes6993,
    calculations: "base-v1",
    benchmark: "7.42",
  },
  {
    datasetVersionId: "5172cbc9-b0c7-4335-99be-5e32e4918abe",
    sourceCommit: "4d8a0126ca2dbadbe396dc728c3af38a3c9ef69c",
    clientVersion: "7028",
    patch: "7.42a",
    changes: changes7028,
    calculations: "base-v1",
    benchmark: "7.42a",
  },
];

const indexes = new Map<string, PurposeIndex>();
const visible = new Set<string>();
export function indexDigest(index: PurposeIndex) {
  return canonicalJsonSha256(
    [...index].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}
let previous: PurposeIndex = new Map();
for (const entry of PURPOSE_RELEASES) {
  if (indexes.has(entry.datasetVersionId))
    throw new Error("Duplicate purpose release");
  previous = applyChanges(previous, entry.changes);
  indexes.set(entry.datasetVersionId, previous);
  // Draft deltas are inspectable by the worker before they qualify for display.
  const records = [...BASELINE_REVIEWS, ...REVIEWED_UPDATES].filter(
    (r) => r.catalog === entry.datasetVersionId,
  );
  const record = records[0];
  if (
    records.length === 1 &&
    record.indexSha256 === indexDigest(previous) &&
    ("rows" in record ||
      (record.reviewer.trim() &&
        Object.keys(record.tasks).length > 0 &&
        Object.values(record.tasks).every(
          (row) =>
            row.decisions.length &&
            row.decisions.every(
              (d) => d.action && d.action !== "暂缓" && d.reason.trim(),
            ),
        )))
  )
    visible.add(entry.datasetVersionId);
}

export function getDraftPurposeIndex(
  identity: Pick<
    PurposeRelease,
    "datasetVersionId" | "sourceCommit" | "clientVersion"
  > | null,
): PurposeIndex | undefined {
  if (!identity) return undefined;
  const verified = PURPOSE_RELEASES.find(
    (release) =>
      release.datasetVersionId === identity.datasetVersionId &&
      release.sourceCommit === identity.sourceCommit &&
      release.clientVersion === identity.clientVersion,
  );
  return verified ? indexes.get(verified.datasetVersionId) : undefined;
}

export function getPurposeIndex(
  identity: Parameters<typeof getDraftPurposeIndex>[0],
) {
  return identity && visible.has(identity.datasetVersionId)
    ? getDraftPurposeIndex(identity)
    : undefined;
}
