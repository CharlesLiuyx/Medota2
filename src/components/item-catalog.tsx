"use client";
import { SearchInput } from "./ui/search-input";
import { SourceText } from "@/i18n/provider";
import { gameLocale } from "@/i18n/config";

import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { withRelease } from "@/domain/releases";
import { useSearchParams } from "next/navigation";
import { ITEM_CATEGORIES, type ItemCatalogRow } from "@/domain/items";
import { useLocale, useTranslations } from "@/i18n/provider";
import { CatalogViewSwitch, useCatalogView } from "./catalog-view-switch";
import { EntityCatalogTable } from "./entity-catalog-table";
import { itemTableEntry } from "./catalog-table-projections";
import {
  CatalogCount,
  CatalogHeader,
  CatalogSearchField,
} from "./catalog-header";
import { CompactSelect } from "./ui/compact-select";
import { HoverTooltip } from "./ui/hover-tooltip";
import { InfiniteList } from "./infinite-list";
import { ItemIcon } from "./item-icon";
import { ItemSummary } from "./item-summary";
const subscribeToHydration = () => () => {};
const hydrated = () => true;
const notHydrated = () => false;
import { searchCatalogRows } from "@/domain/search/catalog";
export function ItemCatalog({
  itemsJson,
  header,
  version,
  imageVersion,
  missingIcons,
}: {
  version: string;
  imageVersion: string | null;
  missingIcons: string[];
  header: ReactNode;
  itemsJson: string;
}) {
  // One JSON value avoids serializing each optional stat as a separate RSC
  // field. Keep the same row objects across filtering and table updates.
  const items = useMemo<Array<ItemCatalogRow & { searchText: string }>>(
    () => JSON.parse(itemsJson),
    [itemsJson],
  );
  const view = useCatalogView();
  const params = useSearchParams();
  const t = useTranslations();
  const ready = useSyncExternalStore(
    subscribeToHydration,
    hydrated,
    notHydrated,
  );
  const q = (params.get("q") ?? "").slice(0, 100);
  const selected = params.get("category") ?? "all";
  const category = Object.hasOwn(ITEM_CATEGORIES, selected) ? selected : "all";
  const lang = useLocale();
  const [draft, setDraft] = useState(q);
  const [previousQ, setPreviousQ] = useState(q);
  if (previousQ !== q) {
    setPreviousQ(q);
    setDraft(q);
  }
  const update = (values: { q?: string; category?: string; lang?: string }) => {
    // The previous replaceState may precede the next useSearchParams render.
    const current = new URLSearchParams(window.location.search);
    const active = current.get("category") ?? "all";
    const next = {
      q: (current.get("q") ?? "").slice(0, 100),
      category: Object.hasOwn(ITEM_CATEGORIES, active) ? active : "all",
      lang,
      ...values,
    };
    const search = new URLSearchParams();
    for (const key of ["view", "sort", "order"]) {
      const value = current.get(key);
      if (value) search.set(key, value);
    }
    if (next.q.trim()) search.set("q", next.q.trim());
    if (next.category !== "all") search.set("category", next.category);
    search.set("lang", next.lang);
    window.history.replaceState(
      null,
      "",
      withRelease(
        `/items${search.size ? `?${search}` : ""}`,
        current.get("release"),
      ),
    );
  };
  const filtered = useMemo(() => {
    return searchCatalogRows(items, q, "item").filter(
      (row) => category === "all" || row.category === category,
    );
  }, [items, q, category]);
  const iconVersion = useCallback(
    (key: string) => (missingIcons.includes(key) ? null : imageVersion),
    [missingIcons, imageVersion],
  );
  const project = useCallback(
    (item: (typeof items)[number]) =>
      itemTableEntry(
        item,
        iconVersion(item.internalName),
        gameLocale(lang) === "en",
        t,
      ),
    [iconVersion, lang, t],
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
          kind="item"
          columnItems={items}
          source={{
            kind: "local",
            items: filtered,
            chunkSize: 8,
            identity: `${version}:${params.get("release")}:${q}:${category}:${lang}`,
          }}
          getKey={(item) => item.internalName}
          project={project}
          label={t("物品结果")}
        />
      ) : (
        <InfiniteList
          source={{
            kind: "local",
            items: filtered,
            chunkSize: 48,
            identity: `${version}:${q}:${category}:${lang}`,
          }}
          getKey={(item) => item.internalName}
          ariaLabel={t("物品结果")}
          className="space-y-1"
          chunkClassName="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8"
          messages={{
            loaded: (shown, total) =>
              t("已显示 {value0} / {value1} 个物品", {
                value0: shown,
                value1: total ?? shown,
              }),
            loadingAfter: t("加载更多物品…"),
            loadingBefore: t("加载前面的物品…"),
            complete: t("已显示全部物品"),
            loadFailed: t("物品加载失败。"),
            retryBefore: t("重试加载前面的物品"),
            retryAfter: t("重试加载更多物品"),
          }}
          renderChunk={(chunk) =>
            chunk.map((item) => {
              const name =
                gameLocale(lang) === "en" ? item.enName : item.zhName;
              return (
                <div
                  role="listitem"
                  key={item.internalName}
                  data-infinite-list-key={item.internalName}
                  className="min-w-0"
                >
                  <HoverTooltip
                    href={`/items/${item.internalName}`}

                    className="flex min-h-[76px] items-center gap-2 bg-[#182127]/65 p-2 hover:bg-[#25313a]"
                    content={
                      <>
                        <div className="mb-3 flex items-center gap-3">
                          <ItemIcon
                            itemKey={item.internalName}
                            version={iconVersion(item.internalName)}
                            large
                          />
                          <p className="text-sm font-semibold">
                            <SourceText
                              sourceLocale={
                                item.nameLocales?.[
                                  gameLocale(lang) === "en" ? "en" : "zh"
                                ]
                              }
                            >
                              {name}
                            </SourceText>
                          </p>
                        </div>
                        <ItemSummary
                          item={item}
                          en={gameLocale(lang) === "en"}
                          compact
                        />
                      </>
                    }
                  >
                    <ItemIcon
                      itemKey={item.internalName}
                      version={iconVersion(item.internalName)}
                    />
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-xs font-medium">
                        <SourceText
                          sourceLocale={
                            item.nameLocales?.[
                              gameLocale(lang) === "en" ? "en" : "zh"
                            ]
                          }
                        >
                          {name}
                        </SourceText>
                      </h2>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {t(ITEM_CATEGORIES[item.category])}
                      </p>
                      <p className="text-[11px] text-[#c4a16a]">
                        {item.cost === null
                          ? t("价格未提供")
                          : t("{value0} 金币", {
                              value0: item.cost,
                            })}
                      </p>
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
      items,
      version,
      iconVersion,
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
            label={t("搜索物品")}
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
              placeholder={t("搜索物品中文、英文或拼音…")}
              className="h-8 w-full bg-transparent pl-7 pr-2 text-xs"
            />
          </CatalogSearchField>
          <p
            role="status"
            className="shrink-0 whitespace-nowrap text-[11px] text-[var(--text-muted)]"
          >
            <CatalogCount count={filtered.length} total={items.length} /> /{" "}
            {items.length} {t("个物品定义")}
          </p>

          <CompactSelect
            name="category"
            disabled={!ready}
            label={t("分类")}
            value={category}
            onChange={select}
          >
            <option value="all">{t("全部分类")}</option>
            {Object.entries(ITEM_CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </CompactSelect>
        </form>
      </CatalogHeader>

      {results}
      {view === "grid" && !filtered.length && (
        <div className="py-16 text-center text-sm text-[var(--text-muted)]">
          {t("没有符合条件的物品，请调整关键词或分类。")}
        </div>
      )}
    </>
  );
}
