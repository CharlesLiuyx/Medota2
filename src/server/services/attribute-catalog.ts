import { createHash } from "node:crypto";
import type { AttributeSummary } from "@/domain/attributes";
import type { ListSlice } from "@/domain/infinite-list";
import { ListCursorError, ListRequestError } from "./catalog-cursor";
export interface AttributeQuery {
  q: string;
  namesOnly?: boolean;
  scope: "common" | "all";
}
export function parseAttributeQuery(params: URLSearchParams): AttributeQuery {
  const q = params.get("q") ?? "",
    scope = params.get("scope") ?? "common";
  if (
    q.length > 100 ||
    !["common", "all"].includes(scope) ||
    !["1", null].includes(params.get("namesOnly")) ||
    ["q", "namesOnly", "scope", "release", "after", "before"].some(
      (key) => params.getAll(key).length > 1,
    )
  )
    throw new ListRequestError("Invalid attribute query");
  return {
    q,
    ...(params.has("namesOnly") ? { namesOnly: true } : {}),
    scope: scope as AttributeQuery["scope"],
  };
}
export const normalizeAttributeSearch = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_'’\-]+/gu, "");
export function attributeSlice(
  entries: AttributeSummary[],
  dataset: string,
  query: AttributeQuery,
  cursors: { after?: string; before?: string } = {},
): ListSlice<Omit<AttributeSummary, "searchText">> {
  if (cursors.after !== undefined && cursors.before !== undefined)
    throw new ListRequestError("Only one cursor is allowed");
  const identity = createHash("sha256")
    .update(JSON.stringify(["attributes-v6", dataset, query]))
    .digest("hex");
  const term = normalizeAttributeSearch(query.q);
  const reasons = new Map<
    AttributeSummary,
    NonNullable<AttributeSummary["match"]>
  >();
  const contains = (value: string) =>
    normalizeAttributeSearch(value).includes(term);
  const selected = entries.filter((entry) => {
    if (query.scope !== "all" && entry.id.includes("~")) return false;
    if (!term) return true;
    const names = [entry.zh, entry.en, entry.id];
    if (names.some((name) => normalizeAttributeSearch(name) === term))
      reasons.set(entry, { kind: "exact" });
    else if (
      names.some(contains) ||
      entry.searchFields?.phonetic.some(contains)
    )
      reasons.set(entry, { kind: "name" });
    else if (query.namesOnly) return false;
    else {
      if (!contains(entry.searchText)) return false;
      const value = entry.searchFields?.enums.find(contains);
      const owner = entry.searchFields?.owners.find(contains);
      if (value)
        reasons.set(entry, {
          kind: "enum",
          value: value.replace(/^\S+\s+/u, ""),
        });
      else if (owner || !entry.searchFields)
        reasons.set(entry, { kind: "owner", value: owner });
      else return false;
    }
    return true;
  });
  const rank = { exact: 0, name: 1, enum: 2, owner: 3 };
  if (term)
    selected.sort(
      (a, b) => rank[reasons.get(a)!.kind] - rank[reasons.get(b)!.kind],
    );
  const encoded = cursors.after ?? cursors.before;
  let offset = 0;
  if (encoded !== undefined) {
    if (encoded.length > 200)
      throw new ListCursorError("invalid_cursor", "Invalid attribute cursor");
    const [hash, index, ...rest] = encoded.split(":");
    if (hash !== identity)
      throw new ListCursorError(
        "stream_mismatch",
        "Attribute cursor belongs to another query or version",
      );
    if (rest.length || !/^\d+$/.test(index ?? ""))
      throw new ListCursorError("invalid_cursor", "Invalid attribute cursor");
    offset = Number(index);
    if (!Number.isSafeInteger(offset) || offset > selected.length)
      throw new ListCursorError("invalid_cursor", "Invalid attribute cursor");
  }
  // The three primary attributes occupy their own group. Keep 48 ordinary
  // cards per chunk so boundaries align at every supported 2/3/4-column width.
  const firstPageSize =
    48 +
    selected.filter((entry) =>
      ["strength", "agility", "intelligence"].includes(entry.id),
    ).length;
  const start =
    cursors.before !== undefined
      ? offset <= firstPageSize
        ? 0
        : offset - 48
      : offset;
  const end =
    cursors.before !== undefined
      ? offset
      : Math.min(selected.length, start + (start === 0 ? firstPageSize : 48));
  return {
    items: selected.slice(start, end).map((entry) => ({
      id: entry.id,
      zh: entry.zh,
      en: entry.en,
      summary: entry.summary,
      count: entry.count,
      owner: entry.owner,
      kinds: entry.kinds,
      ...(reasons.has(entry) ? { match: reasons.get(entry) } : {}),
    })),
    datasetVersionId: dataset,
    total: selected.length,
    previousCursor: start > 0 ? `${identity}:${start}` : null,
    nextCursor: end < selected.length ? `${identity}:${end}` : null,
  };
}
