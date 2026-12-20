import { normalizeSearch } from "./query";

export const itemAliases: ReadonlyMap<string, string> = new Map([
  ["a杖", "item_ultimate_scepter"],
  ["a帐", "item_ultimate_scepter"],
  ["aghs", "item_ultimate_scepter"],
  ["bkb", "item_black_king_bar"],
  ["跳刀", "item_blink"],
]);
type Named = {
  internalName: string;
  zhName: string;
  enName: string;
  searchText: string;
};
export function searchCatalogRows<T extends Named>(
  rows: readonly T[],
  query: string,
  kind: "unit" | "item",
) {
  const term = normalizeSearch(query);
  const alias = kind === "item" ? itemAliases.get(term) : undefined;
  const words = query.trim().split(/\s+/u).map(normalizeSearch).filter(Boolean);
  if (!words.length) return [...rows];
  const exact: T[] = [],
    partial: T[] = [];
  for (const row of rows) {
    if (alias) {
      if (row.internalName === alias) exact.push(row);
      continue;
    }
    if (
      [row.zhName, row.enName, row.internalName].some(
        (name) => normalizeSearch(name) === term,
      )
    )
      exact.push(row);
    else if (words.every((word) => row.searchText.includes(word)))
      partial.push(row);
  }
  return [...exact, ...partial];
}

type SearchableColumn = { name: string; detail?: string; search?: string };

/** A query is shared by the full column picker, including hidden attribute fields. */
export function columnMatcher(query: string) {
  const words = query.trim().split(/\s+/u).map(normalizeSearch).filter(Boolean);
  return (option: SearchableColumn) => {
    if (!words.length) return true;
    const text = normalizeSearch(
      [option.name, option.detail, option.search].join(" "),
    );
    const short = text.replaceAll("每级", "");
    return words.every((word) => text.includes(word) || short.includes(word));
  };
}

export function matchesColumn(query: string, option: SearchableColumn) {
  return columnMatcher(query)(option);
}

/** Resolve only visible, unambiguous fields. Never treat missing stats as zero. */
export function parseStatFilters(
  input: string,
  columns: { key: string; name: string }[],
) {
  const filters: { key: string; accept: (n: number) => boolean }[] = [];
  if (!input.trim()) return filters;
  for (const term of input.normalize("NFKC").split(/[,，]/u)) {
    const match = /^([^<>=]+)(>=|<=|=|>|<)\s*(-?(?:\d+\.?\d*|\.\d+))\s*$/u.exec(
      term,
    );
    if (!match) return null;
    const [, label, op, value] = match;
    const target = normalizeSearch(label)
      .replace(/^移速$/u, "移动速度")
      .replace("每级", "");
    const candidates = columns.filter((c) =>
      [c.key, c.name].some(
        (text) => normalizeSearch(text).replace("每级", "") === target,
      ),
    );
    if (candidates.length !== 1 || !Number.isFinite(Number(value))) return null;
    const threshold = Number(value);
    filters.push({
      key: candidates[0].key,
      accept: (n) =>
        op === ">"
          ? n > threshold
          : op === ">="
            ? n >= threshold
            : op === "<"
              ? n < threshold
              : op === "<="
                ? n <= threshold
                : n === threshold,
    });
  }
  return filters;
}
