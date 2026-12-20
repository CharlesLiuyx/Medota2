"use client";
import { DamageType } from "./damage-type";
import { InlineAbilityName } from "./inline-ability-name";
import { SearchInput } from "./ui/search-input";
import { useEffect, useMemo, useState, useRef, type ReactNode } from "react";
import {
  formatAttributeEnum,
  type AttributeEnumValue,
} from "@/domain/attribute-enums";
import type { ListSlice } from "@/domain/infinite-list";
import {
  browserResources,
  resourceKey,
  loadBrowserResource,
  verifyResourceResponse,
} from "@/browser/resources";
import { CatalogSearchField } from "./catalog-header";
import { useSearchParams } from "next/navigation";
import Link from "./version-link";
import { useLocale, useTranslations } from "@/i18n/provider";
import { CompactSelect } from "./ui/compact-select";
import { InfiniteList } from "./infinite-list";
import { usePageResource } from "./use-page-resource";
import { viewportTurns } from "@/browser/viewport-assets";
import type { AttributeSummary, AttributeRelation } from "@/domain/attributes";
const normalized = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_'’\-]+/gu, "");
const kinds: Record<string, string> = {
  hero: "英雄",
  ability: "技能",
  unit: "单位",
  item: "物品",
};
type Summary = Omit<AttributeSummary, "searchText">;
type Card = Omit<Summary, "count" | "kinds"> &
  Partial<Pick<Summary, "count" | "kinds">>;
type AttributeResult = {
  slice: ListSlice<Summary>;
  totalAttributes: number;
  missing: string[];
};
type SummarySlice = ListSlice<Summary> &
  Partial<Pick<AttributeResult, "totalAttributes" | "missing">>;
export function AttributeCatalog({
  header,
  request,
  deferReferences = false,
  initialSlice,
  totalAttributes,
  version,
}: {
  header: ReactNode;
  request?: Promise<AttributeResult>;
  deferReferences?: boolean;
  initialSlice: ListSlice<Card>;
  totalAttributes?: number;
  version: string;
}) {
  const params = useSearchParams(),
    t = useTranslations(),
    locale = useLocale();
  // Next publishes replaceState through a transition. Echo every edit now,
  // including the checkbox, and compose rapid edits from the same draft.
  const committed = params.toString();
  const [draft, setDraft] = useState(committed),
    [previous, setPrevious] = useState(committed);
  if (previous !== committed) {
    setPrevious(committed);
    setDraft(committed);
  }
  const filters = new URLSearchParams(draft);
  const q = filters.get("q") ?? "",
    scope = filters.get("scope") ?? "common",
    namesOnly = filters.get("namesOnly") === "1";
  const update = (query: string, nextScope = scope, only = namesOnly) => {
    const next = new URLSearchParams(draft);
    if (only) next.set("namesOnly", "1");
    else next.delete("namesOnly");
    if (query) next.set("q", query);
    else next.delete("q");
    next.set("scope", nextScope);
    setDraft(next.toString());
    window.history.replaceState(null, "", `?${next}`);
  };
  const endpoint = `/api/attributes?${new URLSearchParams({ q, scope, ...(namesOnly ? { namesOnly: "1" } : {}), release: params.get("release") ?? "" })}`;
  const [initial] = useState({
    endpoint,
    slice: initialSlice,
    request,
    deferReferences,
  });
  const full = usePageResource(initial.request);
  const pending = Boolean(initial.request && !full);
  const seed = full?.slice ?? initial.slice;
  const [result, setLoaded] = useState<{
    endpoint: string;
    slice: SummarySlice;
    error: boolean;
  }>();
  const showInitial =
    !result || (!initial.deferReferences && endpoint === initial.endpoint);
  const provisional = (pending || initial.deferReferences) && showInitial;
  const loaded = showInitial
    ? { endpoint: initial.endpoint, slice: seed, error: false }
    : result;
  const [retry, setRetry] = useState(0);
  const previousQuery = useRef(q);
  const deferFirstRead = useRef(initial.deferReferences);
  useEffect(() => {
    let disposed = false;
    const key = resourceKey(["attribute-summary/1", version, endpoint]);
    const initialKey = resourceKey([
      "attribute-summary/1",
      version,
      initial.endpoint,
    ]);
    if (
      !initial.deferReferences &&
      !pending &&
      !browserResources.has(initialKey)
    )
      browserResources.set(
        initialKey,
        full
          ? {
              ...seed,
              missing: full.missing,
              totalAttributes: full.totalAttributes,
            }
          : seed,
        60_000,
      );
    const typing = q && q !== previousQuery.current;
    previousQuery.current = q;
    if (initial.endpoint === endpoint && !initial.deferReferences) return;
    if (initial.endpoint !== endpoint) deferFirstRead.current = false;
    const load = () => {
      deferFirstRead.current = false;
      void loadBrowserResource(
        key,
        async () => {
          const response = await fetch(endpoint, {
            signal: AbortSignal.timeout(20_000),
          });
          if (!response.ok) throw new Error("Attribute request failed");
          verifyResourceResponse(response);
          const slice = (await response.json()) as SummarySlice;
          if (slice.datasetVersionId !== version || !Array.isArray(slice.items))
            throw new Error("Attribute version mismatch");
          if (
            initial.deferReferences &&
            (!Array.isArray(slice.missing) ||
              !Number.isSafeInteger(slice.totalAttributes))
          )
            throw new Error("Attribute counts unavailable");
          return slice;
        },
        "foreground",
        60_000,
      )
        .then((slice) => {
          if (!disposed) setLoaded({ endpoint, slice, error: false });
        })
        .catch(() => {
          if (!disposed)
            setLoaded({
              endpoint,
              slice: { items: [], nextCursor: null, previousCursor: null },
              error: true,
            });
        });
    };
    if (deferFirstRead.current && !browserResources.has(key)) {
      const controller = new AbortController();
      // Only delay the supplementary counts for a new, unfiltered visit.
      // New filters replace this queued work; cached answers are immediate.
      void viewportTurns(controller.signal)(180).then(() => {
        if (!disposed) load();
        controller.abort();
      });
      return () => {
        disposed = true;
        controller.abort();
      };
    }
    const timer =
      typing && !browserResources.has(key) ? setTimeout(load, 32) : undefined;
    if (timer === undefined) load();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [endpoint, initial, seed, pending, full, version, retry, q]);
  const renderEntry = (entry: Card) => (
    <div key={entry.id} role="listitem" className="min-w-0">
      <Link
        prefetch={false}
        href={`/attributes/${encodeURIComponent(entry.id)}`}
        className="block h-full space-y-2 bg-[#182127]/65 p-3 hover:bg-[#25313a]"
      >
        <h2 className="text-sm font-semibold break-words">
          {locale === "en" ? entry.en : entry.zh}
        </h2>
        {entry.match && (
          <p className="text-[11px] text-[#8cb9cf]">
            {t(
              {
                exact: "精确名称",
                name: "名称或拼音",
                enum: "枚举值",
                owner: "关联对象",
              }[entry.match.kind],
            )}{" "}
            {entry.match.value}
          </p>
        )}
        <p className="line-clamp-2 text-xs text-[var(--text-muted)]">
          {entry.owner || t(entry.summary)}
        </p>
        <p className="min-h-[1.5em] text-[11px] text-[#c4a16a]">
          {entry.count === undefined ? null : entry.count ? (
            <>
              {entry.kinds?.map((k) => t(kinds[k])).join(" · ")} ·{" "}
              {t("{value0} 条关联", { value0: entry.count })}
            </>
          ) : (
            t("关联数值待核验")
          )}
        </p>
      </Link>
    </div>
  );
  const ready = !provisional && loaded.endpoint === endpoint;
  const total = ready ? loaded.slice.total : undefined;
  const count =
    full?.totalAttributes ?? result?.slice.totalAttributes ?? totalAttributes;
  const missing = full?.missing ?? result?.slice.missing;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="shrink-0">{header}</div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:ml-auto lg:w-auto lg:max-w-none">
          <div className="flex min-w-0 flex-[1_1_100%] items-center gap-3 sm:flex-[0_1_auto]">
            <CatalogSearchField
              label={t("搜索属性")}
              className="w-60 flex-1 sm:flex-none"
              clearLabel={q || namesOnly ? t("清除筛选") : undefined}
              onClear={() => update("", scope, false)}
            >
              <SearchInput
                aria-label={t("搜索属性")}
                placeholder={t("搜索属性、关联对象或拼音…")}
                value={q}
                onQuery={(value) => update(value)}
                className="h-8 w-full bg-transparent pl-7 pr-2 text-xs placeholder:text-[var(--text-muted)]"
              />
            </CatalogSearchField>
            <p
              role="status"
              className={`shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-[var(--text-muted)] ${locale === "en" ? "min-w-[13em]" : "min-w-[11.5em]"}`}
            >
              {t("{value0} / {value1} 个属性", {
                value0:
                  total === undefined
                    ? "…"
                    : new Intl.NumberFormat(locale).format(total),
                value1:
                  count === undefined
                    ? "…"
                    : new Intl.NumberFormat(locale).format(count),
              })}
            </p>
          </div>
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={namesOnly}
              onChange={(e) => update(q, scope, e.target.checked)}
            />
            {t("仅看名称")}
          </label>
          <CompactSelect
            label={t("属性范围")}
            value={scope}
            onValueChange={(value) => update(q, value)}
          >
            <option value="common">{t("通用属性")}</option>
            <option value="all">{t("全部属性与专属参数")}</option>
          </CompactSelect>
        </div>
      </div>
      {missing && missing.length > 0 && (
        <p role="status">
          {t("部分关联来源缺失：{value0}", {
            value0: missing.map((s) => t(s)).join("、"),
          })}
        </p>
      )}
      {ready && !loaded.error && total === 0 && (
        <p className="text-sm">
          {t("没有符合条件的属性，请调整关键词或范围。")}
        </p>
      )}
      {ready && loaded.error && (
        <button onClick={() => setRetry((value) => value + 1)}>
          {t("属性加载失败，点击重试")}
        </button>
      )}
      {!loaded.error && (
        <div aria-busy={!ready}>
          <InfiniteList
            source={{
              kind: "remote",
              endpoint: loaded.endpoint,
              initialSlice: loaded.slice,
              identity: `grid-v2:${version}:${locale}:${loaded.endpoint}:${provisional}`,
            }}
            showComplete={!provisional}
            getKey={(entry) => entry.id}
            ariaLabel={t("属性结果")}
            className="space-y-1"
            chunkClassName="space-y-4"
            renderChunk={(chunk) => {
              const primary = chunk.filter((entry) =>
                ["strength", "agility", "intelligence"].includes(entry.id),
              );
              const rest = chunk.filter(
                (entry) =>
                  !["strength", "agility", "intelligence"].includes(entry.id),
              );
              return (
                <>
                  {primary.length > 0 && (
                    <section aria-label={t("基础属性")} className="space-y-2">
                      <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                        {t("基础属性")}
                      </h2>
                      <div className="grid grid-cols-3 gap-1">
                        {primary.map(renderEntry)}
                      </div>
                    </section>
                  )}
                  <div className="grid grid-cols-2 gap-1 md:grid-cols-3 xl:grid-cols-4">
                    {rest.map(renderEntry)}
                  </div>
                </>
              );
            }}
          />
        </div>
      )}
    </>
  );
}
type RelatedObject = Pick<
  AttributeRelation,
  | "kind"
  | "owner"
  | "href"
  | "field"
  | "zh"
  | "en"
  | "value"
  | "sourcePath"
  | "sourceLine"
  | "modifiers"
> & { label: string; note?: string };
export function AttributeRelations({
  abilityImageVersion,
  relationsJson,
  enumValues,
  version,
}: {
  abilityImageVersion: string;
  relationsJson: string;
  enumValues?: AttributeEnumValue[];
  version: string;
}) {
  const t = useTranslations(),
    locale = useLocale();
  const relations = useMemo<RelatedObject[]>(
    () => JSON.parse(relationsJson),
    [relationsJson],
  );
  const [enumValue, setEnumValue] = useState("all");
  const [kind, setKind] = useState("all"),
    [q, setQ] = useState("");
  const term = normalized(q);
  const filtered = useMemo(
    () =>
      relations.filter(
        (r) =>
          (kind === "all" || r.kind === kind) &&
          (enumValue === "all" ||
            r.value
              .split("|")
              .map((v) => v.trim())
              .includes(enumValue)) &&
          (!term ||
            normalized(`${r.zh} ${r.en} ${r.owner} ${r.field}`).includes(term)),
      ),
    [relations, kind, term, enumValue],
  );
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{t("关联对象")}</h2>
      <p className="text-xs text-[var(--text-muted)]">
        {t(
          "以下是同版本定义中的引用，包含基础值、成长和来源参数；这些数值不能直接求和，也不代表全部在当前对局启用。",
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label={t("搜索关联对象")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("搜索关联对象")}
          className="min-w-0 flex-1 bg-white/5 px-3 py-2 text-xs"
        />
        <CompactSelect
          label={t("对象类型")}
          value={kind}
          onValueChange={setKind}
        >
          <option value="all">{t("全部")}</option>
          {Object.entries(kinds).map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </CompactSelect>
      </div>
      {enumValues && (
        <CompactSelect
          label={t("枚举值筛选")}
          value={enumValue}
          onValueChange={setEnumValue}
        >
          <option value="all">{t("全部枚举值")}</option>
          {enumValues.map((value) => (
            <option key={value.value} value={value.value}>
              {locale === "en" ? value.en : value.zh}
            </option>
          ))}
        </CompactSelect>
      )}
      <p role="status" className="text-xs text-[var(--text-muted)]">
        {t("{value0} 条关联", { value0: filtered.length })}
      </p>
      <InfiniteList
        source={{
          kind: "local",
          items: filtered,
          chunkSize: 48,
          identity: `${version}:${kind}:${q}:${locale}:${enumValue}`,
        }}
        getKey={(r) => `${r.kind}:${r.owner}:${r.field}`}
        ariaLabel={t("属性关联结果")}
        chunkClassName="grid gap-1 sm:grid-cols-2 xl:grid-cols-3"
        renderChunk={(chunk) =>
          chunk.map((r) => (
            <div
              key={`${r.kind}:${r.owner}:${r.field}`}
              role="listitem"
              className="min-w-0 bg-[#182127]/65 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <Link
                  prefetch={false}
                  className="font-semibold text-[#c4a16a]"
                  href={r.href}
                >
                  {r.kind === "ability" ? (
                    <InlineAbilityName
                      internalName={r.owner}
                      assetVersion={abilityImageVersion}
                    >
                      {locale === "en" ? r.en : r.zh}
                    </InlineAbilityName>
                  ) : locale === "en" ? (
                    r.en
                  ) : (
                    r.zh
                  )}
                </Link>
                <span className="shrink-0 text-[var(--text-muted)]">
                  {t(kinds[r.kind])}
                </span>
              </div>
              <div className="mt-2 flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">
                  {r.kind === "hero"
                    ? t(
                        r.field.endsWith("_gain")
                          ? "每级成长"
                          : r.field.endsWith("_min")
                            ? "基础下限"
                            : r.field.endsWith("_max")
                              ? "基础上限"
                              : "基础值",
                      )
                    : r.kind === "unit"
                      ? t("基础值")
                      : t(r.label)}
                </span>
                <span className="min-w-0 text-right font-data [overflow-wrap:anywhere]">
                  <DamageType code={r.value}>
                    {t(formatAttributeEnum(r.value, enumValues, locale))}
                  </DamageType>
                </span>
              </div>
              <details className="mt-2 text-[var(--text-muted)]">
                <summary className="cursor-pointer">
                  {t("字段与条件依据")}
                </summary>
                <p className="mt-2 break-all">
                  {r.sourcePath}
                  {r.sourceLine ? `:${r.sourceLine}` : ""} · {r.field}
                </p>
                {r.note && (
                  <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">
                    {r.note}
                  </p>
                )}
                {Boolean(r.modifiers) && (
                  <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-all text-[10px]">
                    {JSON.stringify(r.modifiers, null, 2)}
                  </pre>
                )}
              </details>
            </div>
          ))
        }
      />
    </section>
  );
}
