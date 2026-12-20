"use client";
import { SearchInput } from "./ui/search-input";
import { SourceText } from "@/i18n/provider";
import { gameLocale } from "@/i18n/config";
import { unitVariant } from "@/presentation/map-labels";

import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { withRelease } from "@/domain/releases";
import { useSearchParams } from "next/navigation";
import { UNIT_CATEGORIES, type UnitDefinition } from "@/domain/units";
import { useLocale, useTranslations } from "@/i18n/provider";
import { CatalogViewSwitch, useCatalogView } from "./catalog-view-switch";
import { useCatalogViewport } from "./use-catalog-viewport";
import { InfiniteList } from "./infinite-list";
import { EntityCatalogTable } from "./entity-catalog-table";
import { unitTableEntry } from "./catalog-table-projections";
import {
  CatalogCount,
  CatalogHeader,
  CatalogSearchField,
} from "./catalog-header";
import { CompactSelect } from "./ui/compact-select";
import { HoverTooltip } from "./ui/hover-tooltip";
import { UnitStats } from "./unit-stats";
import { UnitPortrait, type UnitPortraitRef } from "./unit-portrait";
const subscribeToHydration = () => () => {};
const hydrated = () => true;
const notHydrated = () => false;
import { searchCatalogRows } from "@/domain/search/catalog";
export function UnitCatalog({
  unitsJson,
  header,
}: {
  header: ReactNode;
  unitsJson: string;
}) {
  const units = useMemo<
    Array<UnitDefinition & { searchText: string; portrait?: UnitPortraitRef }>
  >(() => JSON.parse(unitsJson), [unitsJson]);
  const view = useCatalogView();
  const gridChunkSize = useCatalogViewport("units");
  const params = useSearchParams();
  const t = useTranslations();
  const ready = useSyncExternalStore(
    subscribeToHydration,
    hydrated,
    notHydrated,
  );
  const q = (params.get("q") ?? "").slice(0, 100);
  const selected = params.get("category") ?? "all";
  const category = Object.hasOwn(UNIT_CATEGORIES, selected) ? selected : "all";
  const lang = useLocale();
  const [draft, setDraft] = useState(q);
  const [previousQ, setPreviousQ] = useState(q);
  if (previousQ !== q) {
    setPreviousQ(q);
    setDraft(q);
  }
  const update = (values: { q?: string; category?: string; lang?: string }) => {
    const next = { q, category, lang, ...values };
    const search = new URLSearchParams();
    for (const key of ["view", "sort", "order"]) {
      const value = params.get(key);
      if (value) search.set(key, value);
    }
    if (next.q.trim()) search.set("q", next.q.trim());
    if (next.category !== "all") search.set("category", next.category);
    search.set("lang", next.lang);
    window.history.replaceState(
      null,
      "",
      withRelease(
        `/units${search.size ? `?${search}` : ""}`,
        params.get("release"),
      ),
    );
  };
  const matches = useMemo(
    () => searchCatalogRows(units, q, "unit"),
    [units, q],
  );
  const filtered = useMemo(
    () =>
      category === "all"
        ? matches
        : matches.filter((row) => row.category === category),
    [matches, category],
  );
  const project = useCallback(
    (item: (typeof units)[number]) =>
      unitTableEntry(item, lang, gameLocale(lang) === "en", t),
    [lang, t],
  );
  const select = (data: FormData) =>
    update({
      category: String(data.get("category")),
    });
  // Typing updates the controlled input before the URL commits. Keep the
  // existing results mounted without rebuilding every card during that edit.
  const results = useMemo(
    () =>
      view === "table" ? (
        <EntityCatalogTable
          kind="unit"
          columnItems={units}
          source={{
            kind: "local",
            items: filtered,
            chunkSize: 8,
            identity: `${params.get("release")}:${q}:${category}:${lang}`,
          }}
          getKey={(item) => item.internalName}
          project={project}
          label={t("单位结果")}
        />
      ) : (
        <InfiniteList
          source={{
            kind: "local",
            items: filtered,
            chunkSize: gridChunkSize,
            identity: `${params.get("release")}:${q}:${category}:${lang}:${gridChunkSize}`,
          }}
          getKey={(unit) => unit.internalName}
          ariaLabel={t("单位结果")}
          chunkClassName="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8"
          renderChunk={(chunk) =>
            chunk.map((unit) => {
              const name =
                gameLocale(lang) === "en" ? unit.enName : unit.zhName;
              return (
                <div
                  role="listitem"
                  key={unit.internalName}
                  className="min-w-0"
                >
                  <HoverTooltip
                    href={`/units/${unit.internalName}`}
                    className="flex h-[70px] items-center gap-2 overflow-hidden bg-[#182127]/65 p-2 hover:bg-[#25313a]"
                    content={
                      <>
                        <div className="flex items-center gap-2">
                          <UnitPortrait
                            name={name}
                            unitKey={unit.internalName}
                            portrait={unit.portrait}
                            large
                          />
                          <p className="text-sm font-semibold">
                            <SourceText
                              sourceLocale={
                                unit.nameLocales?.[
                                  gameLocale(lang) === "en" ? "en" : "zh"
                                ]
                              }
                            >
                              {name}
                            </SourceText>
                          </p>
                        </div>
                        <p className="my-2 text-[11px] text-[#c4a16a]">
                          {t(UNIT_CATEGORIES[unit.category])} · {t(unit.team)} ·{" "}
                          {t(unit.attack)}
                          {unit.variant &&
                            ` · ${unitVariant(unit.variant, lang)}`}
                        </p>
                        <UnitStats unit={unit} compact />
                        <p className="mt-3 text-[10px] text-[var(--text-muted)]">
                          {t("基础定义值 · 点击查看属性与技能")}
                        </p>
                      </>
                    }
                  >
                    <UnitPortrait
                      name={name}
                      unitKey={unit.internalName}
                      portrait={unit.portrait}
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-xs font-medium">
                        <SourceText
                          sourceLocale={
                            unit.nameLocales?.[
                              gameLocale(lang) === "en" ? "en" : "zh"
                            ]
                          }
                        >
                          {name}
                        </SourceText>
                      </h2>
                      <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                        {t(UNIT_CATEGORIES[unit.category])} · {t(unit.team)}
                      </p>
                      {(unit.category === "event" ||
                        unit.category === "helper") && (
                        <p className="text-[10px] text-[#c4a16a]">
                          {t("当前对局适用性待核")}
                        </p>
                      )}
                      {unit.variant && (
                        <p className="truncate text-[10px] text-[#a8b4be]">
                          {unitVariant(unit.variant, lang)}
                        </p>
                      )}
                    </div>
                  </HoverTooltip>
                </div>
              );
            })
          }
        />
      ),
    [
      view,
      filtered,
      params,
      q,
      category,
      lang,
      t,
      project,
      units,
      gridChunkSize,
    ],
  );
  return (
    <>
      <CatalogHeader header={header} viewSwitch={<CatalogViewSwitch />}>
        <form
          className="flex flex-wrap items-center gap-1.5"
          autoComplete="off"
          onSubmit={(event) => event.preventDefault()}
        >
          <CatalogSearchField
            label={t("搜索单位")}
            clearLabel={q || category !== "all" ? t("清除筛选") : undefined}
            onClear={() => {
              setDraft("");
              update({ q: "", category: "all" });
            }}
            iconOnly
          >
            <SearchInput
              name="q"
              disabled={!ready}
              value={draft}
              onQuery={(value) => {
                setDraft(value);
                update({ q: value });
              }}
              placeholder={t("搜索单位中文、英文或拼音…")}
              className="h-8 w-full bg-transparent pl-7 pr-2 text-xs"
            />
          </CatalogSearchField>
          <p
            role="status"
            className="shrink-0 whitespace-nowrap text-[11px] text-[var(--text-muted)]"
          >
            <CatalogCount count={filtered.length} total={units.length} /> /{" "}
            {units.length} {t("个单位定义")}
          </p>

          <CompactSelect
            name="category"
            disabled={!ready}
            label={t("分类")}
            value={category}
            onChange={select}
          >
            <option value="all">{t("全部分类")}</option>
            {Object.entries(UNIT_CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </CompactSelect>
        </form>
      </CatalogHeader>
      {q && matches.length > 1 && (
        <div className="my-2 flex flex-wrap gap-2 text-xs">
          {Object.entries(UNIT_CATEGORIES).map(([key, label]) => {
            const count = matches.filter((u) => u.category === key).length;
            return count ? (
              <button
                key={key}
                type="button"
                className="bg-white/5 px-2 py-1 aria-pressed:text-[var(--accent-hover)]"
                aria-pressed={category === key}
                onClick={() =>
                  update({ category: category === key ? "all" : key })
                }
              >
                {t(label)} · {count}
              </button>
            ) : null;
          })}
        </div>
      )}

      {results}
      {view === "grid" && !filtered.length && (
        <div className="py-16 text-center text-sm text-[var(--text-muted)]">
          {t("没有符合条件的单位，请调整关键词或分类。")}
        </div>
      )}
    </>
  );
}
