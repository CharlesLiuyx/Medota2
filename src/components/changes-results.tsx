"use client";

import { useMemo, type ComponentProps, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "@/i18n/provider";
import {
  CHANGE_TABLE_KINDS,
  orderChangeRows,
} from "@/presentation/changes-table";
import { normalizeSearch } from "@/domain/search/query";
import { impactLabels, impactCategory } from "@/presentation/changes-table";
import type { EntityPreview } from "@/presentation/entity-preview";
import { ChangesTable } from "./changes-table";
import { usePageResource } from "./use-page-resource";

export function ComparisonContent({
  request,
  fallback,
}: {
  request: Promise<ReactNode>;
  fallback: ReactNode;
}) {
  // A navigation can show its own filters immediately. Commit the response
  // once it arrives without waiting for a suspended fallback's reveal delay.
  return usePageResource(request) ?? fallback;
}

export function ChangesResults({
  groups,
  identity,
  audit,
  sameVersion,
  noChanges,
  ...props
}: ComponentProps<typeof ChangesTable> & {
  audit: ReactNode;
  sameVersion: boolean;
  noChanges: boolean;
}) {
  const t = useTranslations();
  const params = useSearchParams();
  const kind = params.get("entity") ?? "all";
  const category = params.get("category") ?? "all";
  const query = (params.get("q") ?? "").trim().slice(0, 100).toLowerCase();
  const filtered = useMemo(() => {
    const primary = CHANGE_TABLE_KINDS.some((value) => value === kind);
    const direction = Object.hasOwn(impactLabels, category);
    const contains = (text?: string) => text?.toLowerCase().includes(query);
    const term = normalizeSearch(query);
    const matchesName = (entity: EntityPreview) =>
      contains(entity.name) ||
      Boolean(
        term &&
        [entity.key, ...(entity.searchNames ?? [])].some((value) =>
          /^[a-z]{1,3}$/u.test(term)
            ? normalizeSearch(value) === term
            : normalizeSearch(value).includes(term),
        ),
      );
    const result = groups
      .filter((group) => !primary || group.kind === kind)
      .map((group) => ({
        ...group,
        rows: orderChangeRows(
          group.rows.filter(
            (row) =>
              (kind === "all" ||
                primary ||
                row.evidenceRef?.kinds.includes(kind) ||
                row.evidence.some((e) => e.entityType === kind) ||
                (kind === "ability" && row.entity.kind === "ability")) &&
              (category === "all" ||
                (direction
                  ? impactCategory(row) === category
                  : row.category === category)) &&
              (!query ||
                matchesName(group.entity) ||
                matchesName(row.entity) ||
                [row.entity.name, row.label, row.before, row.after].some(
                  contains,
                ) ||
                row.notes.some((note) => contains(note.text))),
          ),
        ),
      }))
      .filter((group) => group.rows.length)
      .map((group) => ({
        ...group,
        score: Math.max(...group.rows.map((row) => row.impact.score)),
      }))
      .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
    let ordinal = 1;
    for (const kind of CHANGE_TABLE_KINDS)
      for (const group of result.filter((group) => group.kind === kind)) {
        group.start = ordinal;
        ordinal += group.rows.length;
      }
    const textOnly = query
      ? result.reduce(
          (n, group) =>
            matchesName(group.entity)
              ? n
              : n + group.rows.filter((row) => !matchesName(row.entity)).length,
          0,
        )
      : 0;
    return { groups: result, count: ordinal - 1, textOnly };
  }, [groups, kind, category, query]);
  return (
    <>
      <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <p role="status">
          {sameVersion
            ? t("起始与目标为同一版本。")
            : t("{value0} 个对象 · {value1} 项可读数据变化", {
                value0: filtered.groups.length,
                value1: filtered.count,
              })}
          {filtered.textOnly > 0 && (
            <>
              {" "}
              ·{" "}
              {t("字段、数值或说明命中 {count} 项", {
                count: filtered.textOnly,
              })}
            </>
          )}
        </p>
        {audit}
      </div>
      <ChangesTable
        {...props}
        groups={filtered.groups}
        identity={`${identity}:${kind}:${category}:${query}`}
      />
      {!filtered.count && (
        <p className="py-8 text-sm text-[var(--text-secondary)]">
          {noChanges
            ? t("所选范围没有可确认的端点变化。")
            : t("没有符合筛选的可读变化；未解释的记录保留在原始资料中。")}
        </p>
      )}
    </>
  );
}
