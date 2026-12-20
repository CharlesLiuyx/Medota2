import "server-only";
import { createHash } from "node:crypto";
import { betweenBatches, yieldToPage } from "./change-priority";
import { arrayContentBytes } from "./projection-size";
import { ResourceCache } from "@/lib/resource-cache";
import { canonicalJson, sha256 } from "@/lib/hash";
import {
  changeTableGroups,
  type ChangeTableGroup,
} from "@/presentation/changes-table";
import type {
  EntityVersionDiff,
  EntityVersionChange,
} from "@/domain/entity-version-diff";
import type { Locale } from "@/i18n/locale";
import type { ReleaseOption } from "@/domain/releases";
import {
  getReleaseChangesView,
  readChangeInputs,
  type ChangeInputs,
} from "./release-changes";
import { entityDiffResourceId } from "./entity-version-diff";

type ChangeView = Awaited<ReturnType<typeof getReleaseChangesView>>;
interface ChangeResources {
  from: string;
  to: string;
  locale: Locale;
  diffId: string;
  groups: ChangeTableGroup[];
  technical: EntityVersionChange[];
  unresolved: EntityVersionDiff["unresolved"];
  inputsKey: string;
  references: ChangeView["references"];
  patch: Pick<NonNullable<ChangeView["patch"]>, "source" | "toPatch"> | null;
}
function createChangeCache() {
  return {
    pending: new Map<string, Promise<ReturnType<typeof present>>>(),
    resources: new ResourceCache<{ bundle: ChangeResources; bytes: number }>({
      sizeOf: ({ bytes }) => bytes,
      entries: 6,
      bytes: 48 * 1024 * 1024,
    }),
    resourceIds: new ResourceCache<string>({ entries: 6, bytes: 1024 }),
    identities: new WeakMap<object, number>(),
    sequence: 0,
  };
}
const runtime = globalThis as typeof globalThis & {
  medota2ChangeResources?: ReturnType<typeof createChangeCache>;
};
const cache =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2ChangeResources ??= createChangeCache())
    : createChangeCache();
const { resources, resourceIds, identities } = cache;
// Only a live, verified immutable object can match its previous identity.
// The index never retains a snapshot, localization file or catalog head.
function identity(value?: object | null) {
  if (!value) return null;
  const known = identities.get(value);
  if (known) return known;
  const id = ++cache.sequence;
  identities.set(value, id);
  return id;
}
function inputKey(input: ChangeInputs, diffId: string) {
  const art = (items: ChangeInputs["oldItems"]) => [
    items?.meta?.assetDatasetVersionId,
    items?.imageVersion,
    identity(items?.snapshot),
  ];
  return sha256(
    JSON.stringify([
      diffId,
      input.from,
      input.to,
      input.locale,
      identity(input.changes),
      identity(input.before),
      identity(input.after),
      identity(input.beforeTokens),
      identity(input.afterTokens),
      input.oldPortraits,
      input.newPortraits,
      art(input.oldItems),
      art(input.newItems),
    ]),
  );
}

export async function prepareChangeResources(
  diff: EntityVersionDiff,
  from: ReleaseOption,
  to: ReleaseOption,
  locale: Locale,
) {
  const input = await readChangeInputs(from, to, diff.changes, locale);
  const diffId = entityDiffResourceId(diff);
  const inputsKey = inputKey(input, diffId);
  const previous = resourceIds.peek(inputsKey);
  if (previous) {
    const stored = readChangeResource(previous, diff, locale);
    // Different artwork can share the same evidence URL.
    if (stored?.inputsKey === inputsKey) return present(previous, stored);
  }
  // Coalesce only after admission and all input identities were checked.
  const existing = cache.pending.get(inputsKey);
  if (existing) return existing;
  const pending = buildResources(input, diff, inputsKey, diffId);
  cache.pending.set(inputsKey, pending);
  try {
    return await pending;
  } finally {
    cache.pending.delete(inputsKey);
  }
}

async function buildResources(
  input: ChangeInputs,
  diff: EntityVersionDiff,
  inputsKey: string,
  diffId: string,
) {
  const { locale } = input;
  await yieldToPage();
  const view = await getReleaseChangesView(input);
  await betweenBatches();
  const groups = changeTableGroups(view.groups, locale);
  const bundle: ChangeResources = {
    from: diff.fromVersion,
    to: diff.toVersion,
    locale,
    diffId,
    groups,
    technical: view.technical,
    unresolved: diff.unresolved,
    inputsKey,
    references: view.references,
    patch: view.patch
      ? { source: view.patch.source, toPatch: view.patch.toPatch }
      : null,
  };
  const resourceId = await evidenceId(bundle);
  const header = { ...bundle, groups: [], technical: [], unresolved: [] };
  const bytes =
    Buffer.byteLength(JSON.stringify(header)) +
    (await arrayContentBytes(groups, betweenBatches)) +
    (await arrayContentBytes(bundle.technical, betweenBatches)) +
    (await arrayContentBytes(bundle.unresolved, betweenBatches));
  resources.set(resourceId, { bundle, bytes });
  if (resources.has(resourceId)) resourceIds.set(inputsKey, resourceId);
  return present(resourceId, bundle);
}
// Preserve the exact canonical JSON of [version, diff, locale, groups,
// technical, unresolved]. Stream large array interiors in stable order.
async function evidenceId(bundle: ChangeResources) {
  const hash = createHash("sha256");
  const head = canonicalJson([
    "change-evidence/1",
    bundle.diffId,
    bundle.locale,
  ]);
  hash.update(head.slice(0, -1));
  const groups = bundle.groups.map((group) => [
    group.key,
    group.rows.map((row) => [row.key, row.evidence]),
  ]);
  for (const list of [groups, bundle.technical, bundle.unresolved]) {
    hash.update(",[");
    const batch = list === groups ? 8 : 64;
    for (let i = 0; i < list.length; i += batch) {
      await betweenBatches();
      if (i) hash.update(",");
      hash.update(canonicalJson(list.slice(i, i + batch)).slice(1, -1));
    }
    hash.update("]");
  }
  return hash.update("]").digest("hex");
}

function present(resourceId: string, bundle: ChangeResources) {
  const { groups, locale } = bundle;
  const base = `/api/releases/change-resource?${new URLSearchParams({ from: bundle.from, to: bundle.to, lang: locale, resource: resourceId })}`;
  return {
    resourceId,
    bundle,
    auditUrl: `${base}&audit=1`,
    groups: groups.map((group) => ({
      ...group,
      rows: group.rows.map((row) => ({
        ...row,
        evidence: [],
        ...(row.evidence.length
          ? {
              evidenceRef: {
                url: `${base}&${new URLSearchParams({ group: group.key, row: row.key })}`,
                count: row.evidence.length,
                kinds: [
                  ...new Set(row.evidence.map((entry) => entry.entityType)),
                ],
              },
            }
          : {}),
      })),
    })),
  };
}
export function readChangeResource(
  resourceId: string,
  diff: EntityVersionDiff,
  locale: Locale,
) {
  const bundle = resources.peek(resourceId)?.bundle;
  return bundle?.from === diff.fromVersion &&
    bundle.to === diff.toVersion &&
    bundle.locale === locale &&
    bundle.diffId === entityDiffResourceId(diff)
    ? bundle
    : undefined;
}
