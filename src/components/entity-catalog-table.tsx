"use client";

import {
  damageTypeColumn,
  abilityTablePlan,
  pendingAbilityColumns,
  prioritizeAbilityColumns,
} from "@/presentation/ability-table-columns";
import type { PurposeFilter } from "@/domain/ability-purpose/filter";
import { abilityTableStat } from "./ability-table-stat";
import { abilityRatingField, AbilityRatingInfo } from "./ability-rating";
import {
  calcKey,
  isCalculatedColumn,
  isOutputColumn,
} from "@/domain/ability-purpose/ratings";
import { DamageType } from "./damage-type";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { parseStatFilters } from "@/domain/search/catalog";
import { SearchInput } from "./ui/search-input";
import { TextWidthSample } from "./ui/text-width-sample";
import { HERO_ROLES } from "@/domain/heroes";
import { labels } from "@/presentation/dota";
import {
  HERO_DEFAULT_TABLE_COLUMNS,
  currentColumnKey,
  pendingHeroColumns,
} from "@/presentation/catalog-table-columns";
import { CatalogTableHeader } from "./catalog-table-header";
import headerStyles from "./catalog-table-header.module.css";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@/i18n/provider";
import {
  sortCatalogRows,
  catalogNumericValue,
  formatCatalogNumberText,
  type CatalogSortValue,
} from "@/presentation/catalog-table";
import type { AttributeOwnerKind } from "@/domain/attributes";
import { formatAttributeEnum } from "@/domain/attribute-enums";
import {
  useCatalogTableAttributes,
  useCatalogAttributeValues,
} from "./use-catalog-table-attributes";
import {
  CatalogTableColumnSettings,
  useCatalogColumns,
} from "./catalog-table-column-settings";
import type { EntityPreview } from "@/presentation/entity-preview";
import {
  EntityReference,
  EntityReferenceWidthSample,
} from "./entity-reference";
import { GroupedTable, type GroupedTableColumn } from "./ui/grouped-table";
import {
  isCompleteCatalogSlice,
  loadCompleteList,
  type InfiniteListSource,
  type RemoteCursorListSource,
} from "./infinite-list";

export interface CatalogTableEntry {
  entity: EntityPreview;
  preview?: ReactNode;
  category: string;
  fields: Array<{
    key: string;
    label: string;
    value: ReactNode;
    renderValue?: (decimals?: number) => ReactNode;
    sortValue: CatalogSortValue;
    sortGroup?: string;
    samples?: string[];
    attributeKey?: string;
  }>;
}
export type AbilityTableMode = "raw" | "comparisons" | "ratings";
interface CatalogTableProps<T> {
  kind: AttributeOwnerKind;
  abilityTableMode?: AbilityTableMode;
  purposeFilter?: PurposeFilter;
  columnItems?: readonly T[];
  source: InfiniteListSource<T>;
  getKey: (item: T) => string | number;
  project: (item: T) => CatalogTableEntry;
  label: string;
  paused?: boolean;
}

export function EntityCatalogTable<T>(props: CatalogTableProps<T>) {
  const attributes = useCatalogTableAttributes(props.kind);
  return <ResolvedCatalogTable {...props} attributes={attributes} />;
}

/** Sorting requires the complete filtered result, including when IndexedDB is unavailable. */
function ResolvedCatalogTable<T>({
  kind,
  abilityTableMode,
  purposeFilter,
  columnItems,
  attributes,
  source,
  getKey,
  project,
  label,
  paused,
}: CatalogTableProps<T> & {
  attributes: ReturnType<typeof useCatalogTableAttributes>;
}) {
  const t = useTranslations();
  const remote = source.kind === "remote" ? source : undefined;
  const endpoint = remote?.endpoint ?? "";
  const initialSlice = remote?.initialSlice;
  const wholePage = useMemo(
    () => initialSlice && isCompleteCatalogSlice(initialSlice, getKey),
    [initialSlice, getKey],
  );
  const [result, setResult] = useState<{
    initial: RemoteCursorListSource<T>["initialSlice"];
    items: T[];
  }>();
  const [errorSource, setErrorSource] = useState<typeof initialSlice>();
  const error = Boolean(initialSlice && errorSource === initialSlice);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (paused || !initialSlice || wholePage) return;
    const controller = new AbortController();
    void loadCompleteList(
      { kind: "remote", endpoint, initialSlice },
      getKey,
      controller.signal,
    )
      .then((items) => {
        if (!controller.signal.aborted)
          setResult({ initial: initialSlice, items });
      })
      .catch(() => {
        if (!controller.signal.aborted) setErrorSource(initialSlice);
      });
    return () => controller.abort();
  }, [endpoint, initialSlice, getKey, paused, attempt, wholePage]);
  const loaded =
    result && result.initial === initialSlice ? result.items : undefined;
  const complete = source.kind === "local" || Boolean(wholePage || loaded);
  return (
    <>
      <CatalogRows
        kind={kind}
        abilityTableMode={abilityTableMode}
        purposeFilter={purposeFilter}
        columnItems={columnItems}
        attributes={attributes}
        items={
          source.kind === "local"
            ? source.items
            : (loaded ?? source.initialSlice.items)
        }
        project={project}
        identity={
          source.kind === "local"
            ? (source.identity ?? "catalog")
            : `${endpoint}:${complete}`
        }
        windowIdentity={
          source.kind === "local"
            ? source.identity
            : kind === "ability"
              ? source.endpoint
              : undefined
        }
        label={label}
        ready={complete}
      />
      {/* Loading more pages must not move the sort and menu targets. */}
      {!complete && (
        <p
          role={error ? "alert" : "status"}
          className="pointer-events-none sticky bottom-2 z-10 mx-auto w-fit rounded bg-[var(--surface-elevated)] px-3 py-1 text-xs text-[var(--text-secondary)] shadow"
        >
          {error
            ? t("表格资料加载失败。")
            : t("正在准备完整表格，完成后可排序…")}
          {error && (
            <button
              type="button"
              className="pointer-events-auto ml-2 underline"
              onClick={() => {
                setErrorSource(undefined);
                setAttempt(attempt + 1);
              }}
            >
              {t("重试")}
            </button>
          )}
        </p>
      )}
    </>
  );
}

type TableRow = CatalogTableEntry & {
  fieldsByKey: Map<string, CatalogTableEntry["fields"][number]>;
};
// The values and precision survive a sort. Avoid rebuilding thousands of
// tooltip components when React moves the existing rows.
const CatalogField = memo(function CatalogField({
  field,
  decimals,
  ready,
}: {
  field?: TableRow["fields"][number];
  decimals?: number;
  ready: boolean;
}) {
  return (
    <span className="whitespace-pre-line tabular-nums">
      {field?.renderValue?.(decimals) ??
        (typeof field?.value === "number" || typeof field?.value === "string"
          ? formatCatalogNumberText(String(field.value), decimals)
          : (field?.value ?? (ready ? "—" : "…")))}
    </span>
  );
});
type TableGroup = { key: string; rows: TableRow[] };
// Replica searches return the same immutable rows. Keep their projections
// only while this table uses the same locale and asset-aware projector.
function createRowProjector<T>(project: (item: T) => CatalogTableEntry) {
  const rows = new WeakMap<object, TableRow>();
  return (item: T) => {
    const key = item && typeof item === "object" ? item : null;
    const previous = key && rows.get(key);
    if (previous) return previous;
    const entry = project(item);
    const row = {
      ...entry,
      fieldsByKey: new Map(entry.fields.map((field) => [field.key, field])),
    };
    if (key) rows.set(key, row);
    return row;
  };
}

const rowKey = (entry: TableRow) => entry.entity.key;
const rowProps = (entry: TableRow) => ({
  "data-catalog-entity": entry.entity.key,
});
function CatalogRows<T>({
  kind,
  abilityTableMode,
  purposeFilter,
  columnItems,
  attributes,
  items,
  project,
  identity,
  windowIdentity,
  label,
  ready = true,
}: {
  kind: AttributeOwnerKind;
  abilityTableMode?: AbilityTableMode;
  purposeFilter?: PurposeFilter;
  columnItems?: readonly T[];
  attributes: ReturnType<typeof useCatalogTableAttributes>;
  items: readonly T[];
  project: (item: T) => CatalogTableEntry;
  identity: string;
  windowIdentity?: string;
  label: string;
  ready?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const params = useSearchParams();
  const sortKey = currentColumnKey(
    kind,
    params.get("sort") ?? (kind === "hero" ? "category" : ""),
  );
  const direction = params.get("order") === "desc" ? "desc" : "asc";
  const allItems = columnItems ?? items;
  const projectRow = useMemo(() => createRowProjector(project), [project]);
  const projectedItems = useMemo(
    () => allItems.map(projectRow),
    [allItems, projectRow],
  );
  const basicEntries = useMemo(
    () => (allItems === items ? projectedItems : items.map(projectRow)),
    [allItems, items, projectedItems, projectRow],
  );
  const baseFields = useMemo(() => {
    const all = new Map<string, string>();
    const fixed: Record<string, string> =
      kind === "hero"
        ? {
            attack: "攻击类型",
            ...Object.fromEntries(
              HERO_ROLES.map((role) => [`role:${role}`, labels[role]]),
            ),
            base_strength: "力量",
            base_agility: "敏捷",
            base_intelligence: "智力",
            movement_speed: "移动速度",
            complexity: "操作难度",
          }
        : kind === "ability"
          ? {
              ...(projectedItems.some((entry) =>
                entry.fieldsByKey.has("strength"),
              )
                ? { strength: "强度" }
                : {}),
              purpose: "作用",
              owners: "所属英雄",
              description: "效果说明",
              behavior: "施法方式",
              AbilityCooldown: "冷却时间",
              AbilityManaCost: "魔法消耗",
              upgrades: "升级",
            }
          : {};
    for (const [key, name] of Object.entries(fixed)) all.set(key, t(name));
    const attributeKeys = new Set<string>();
    for (const entry of projectedItems)
      for (const field of entry.fields) {
        if (!all.has(field.key)) all.set(field.key, field.label);
        if (field.attributeKey) attributeKeys.add(field.attributeKey);
      }
    return {
      fields: [...all].map(([key, name]) => ({ key, name })),
      attributeKeys,
    };
  }, [kind, projectedItems, t]);
  const extraFields = useMemo(
    () =>
      (
        attributes.data?.columns ??
        (attributes.loading && kind === "ability"
          ? pendingAbilityColumns
          : attributes.loading && kind === "hero"
            ? pendingHeroColumns
            : [])
      ).filter((field) => {
        // The server already knows which sets of columns are available.
        // Avoid inserting a temporary rating toolbar on an unreviewed release.
        if (!attributes.data && "comparison" in field) {
          if (!abilityTableMode || abilityTableMode === "raw") return false;
          if (abilityTableMode !== "ratings" && isCalculatedColumn(field.key))
            return false;
        }
        return (
          !baseFields.attributeKeys.has(field.key) &&
          !baseFields.fields.some((base) => base.key === field.field)
        );
      }),
    [attributes.data, attributes.loading, baseFields, kind, abilityTableMode],
  );
  const ranked =
    kind === "ability" &&
    baseFields.fields.some((field) => field.key === "strength");
  const abilityPlan = useMemo(
    () =>
      kind === "ability" ? abilityTablePlan(purposeFilter, ranked) : undefined,
    [kind, purposeFilter, ranked],
  );
  const defaultKeys = useMemo(
    () =>
      kind === "hero"
        ? HERO_DEFAULT_TABLE_COLUMNS
        : (abilityPlan?.defaults ?? [
            "entity",
            "category",
            ...baseFields.fields.map((field) => field.key),
          ]),
    [kind, baseFields, abilityPlan],
  );
  const preferences = useCatalogColumns(kind, ranked, abilityPlan?.profile);
  const selected = useMemo(() => {
    const keys = preferences.selected ?? defaultKeys;
    // A saved custom view predating the first ranked query has no metric column.
    if (
      kind !== "ability" ||
      preferences.strengthHidden ||
      !defaultKeys.includes("strength") ||
      keys.includes("strength")
    )
      return keys;
    const visible = [...keys];
    visible.splice(1, 0, "strength");
    return visible;
  }, [preferences.selected, preferences.strengthHidden, defaultKeys, kind]);
  const visible = useMemo(() => new Set(selected), [selected]);
  const extraNames = useMemo(
    () =>
      extraFields.map((field) => ({
        key: field.key,
        name:
          kind === "ability" &&
          field.key === damageTypeColumn &&
          visible.has(calcKey("effectiveDps"))
            ? t("标注伤害类型")
            : locale === "en"
              ? field.en
              : field.zh,
        detail: isCalculatedColumn(field.key)
          ? t("按技能等级计算")
          : "comparison" in field
            ? t("按技能作用匹配")
            : [locale === "en" ? field.ownerEn : field.ownerZh, field.field]
                .filter(Boolean)
                .join(" · "),
        search: `${field.zh} ${field.en} ${field.ownerZh ?? ""} ${field.ownerEn ?? ""} ${field.field}`,
      })),
    [extraFields, kind, locale, t, visible],
  );
  const options = useMemo(() => {
    const all = [
      { key: "entity", name: t("对象") },
      { key: "category", name: t("分类") },
      ...baseFields.fields.map((field) => ({
        ...field,
        detail: field.key.startsWith("role:") ? t("角色") : undefined,
      })),
      ...extraNames,
    ];
    return abilityPlan
      ? prioritizeAbilityColumns(all, selected, [
          ...defaultKeys,
          ...abilityPlan.related,
        ])
      : all;
  }, [t, baseFields, extraNames, abilityPlan, selected, defaultKeys]);
  const fields = useMemo(
    () =>
      [...baseFields.fields, ...extraNames].filter((field) =>
        visible.has(field.key),
      ),
    [baseFields, extraNames, visible],
  );
  const selectedExtraFields = useMemo(
    () => extraFields.filter((field) => visible.has(field.key)),
    [extraFields, visible],
  );
  // Keep the virtual window stable while the manifest arrives. The resource
  // hook omits the basis for catalogs that only support fixed values.
  const basis =
    kind === "ability" && params.get("basis") === "fixed"
      ? "fixed"
      : "standard";
  const attributeValues = useCatalogAttributeValues(
    attributes.data,
    selectedExtraFields.map((field) => field.key),
    purposeFilter?.level,
    basis,
  );
  const columnReady = useCallback(
    (key: string) =>
      ready &&
      (!selectedExtraFields.some((field) => field.key === key) ||
        Boolean(attributeValues.loaded?.has(key))),
    [ready, selectedExtraFields, attributeValues.loaded],
  );
  const entries = useMemo(
    () =>
      !selectedExtraFields.length || !attributeValues.loaded?.size
        ? basicEntries
        : basicEntries.map((entry) => {
            const fieldsByKey = new Map(entry.fieldsByKey);
            for (const field of selectedExtraFields) {
              const values =
                attributeValues.values?.[field.key]?.[entry.entity.key];
              if (!values) continue;
              const name = locale === "en" ? field.en : field.zh;
              if (!Array.isArray(values)) {
                if ("role" in values && isCalculatedColumn(field.key))
                  fieldsByKey.set(
                    field.key,
                    abilityRatingField(field.key, name, values),
                  );
                else if (
                  "comparison" in field &&
                  "parts" in values &&
                  values.parts.length
                )
                  fieldsByKey.set(
                    field.key,
                    abilityTableStat(field.key, name, values, locale),
                  );
                continue;
              }
              if (!values.length || !field.attributeId) continue;
              if (
                kind === "ability" &&
                values.every((value) => value === "未提供")
              )
                continue;
              const attributeId = field.attributeId;
              fieldsByKey.set(field.key, {
                key: field.key,
                label: name,
                value: values.join(" / "),
                ...(kind === "ability" && field.enumValues
                  ? {
                      samples: values.map((value) =>
                        t(formatAttributeEnum(value, field.enumValues, locale)),
                      ),
                    }
                  : {}),
                renderValue: (decimals) => (
                  <EntityReference
                    entity={{
                      kind: "attribute",
                      key: attributeId,
                      name,
                      href: `/attributes/${encodeURIComponent(field.attributeId)}`,
                      attributeValue: values.join(" / "),
                      attributeField: field.field,
                    }}
                    inline
                    icon={false}
                  >
                    {field.attributeId === "damage-type"
                      ? values.map((value, i) => (
                          <DamageType code={value} key={i}>
                            {t(
                              formatAttributeEnum(
                                value,
                                field.enumValues,
                                locale,
                              ),
                            )}
                          </DamageType>
                        ))
                      : values
                          .map((value) =>
                            formatCatalogNumberText(
                              t(
                                formatAttributeEnum(
                                  value,
                                  field.enumValues,
                                  locale,
                                ),
                              ),
                              decimals,
                            ),
                          )
                          .join("\n")}
                  </EntityReference>
                ),
                sortValue: catalogNumericValue(values.join(" / ")),
              });
            }
            return { ...entry, fieldsByKey };
          }),
    [
      basicEntries,
      selectedExtraFields,
      attributeValues.loaded,
      attributeValues.values,
      locale,
      t,
      kind,
    ],
  );
  const resetSort = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("sort");
    url.searchParams.delete("order");
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  };
  const activeSort =
    columnReady(sortKey) &&
    visible.has(sortKey) &&
    (sortKey === "entity" ||
      sortKey === "category" ||
      fields.some((field) => field.key === sortKey))
      ? sortKey
      : "";
  const [condition, setCondition] = useState("");
  const [pinned, setPinned] = useState<string[]>([]);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const filters = useMemo(
    () => parseStatFilters(condition, fields),
    [condition, fields],
  );
  const filtered = useMemo(
    () =>
      entries.filter((entry) => {
        if (onlyPinned && !pinned.includes(entry.entity.key)) return false;
        return (
          filters?.every(({ key, accept }) => {
            const raw = entry.fieldsByKey.get(key)?.sortValue;
            const value = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw;
            return typeof value === "number" && accept(value);
          }) ?? true
        );
      }),
    [entries, filters, onlyPinned, pinned],
  );
  const stableRows =
    kind === "hero" && filtered.length <= 160 && selected.length <= 36;
  const groups = useMemo(() => {
    const sorted = activeSort
      ? sortCatalogRows(
          filtered,
          (entry) =>
            activeSort === "entity"
              ? entry.entity.name
              : activeSort === "category"
                ? entry.category
                : (entry.fieldsByKey.get(activeSort)?.sortValue ?? null),
          direction,
          locale,
          activeSort.startsWith("effect:")
            ? (entry) => entry.fieldsByKey.get(activeSort)?.sortGroup
            : undefined,
        )
      : filtered;
    // A small hero roster can move keyed rows within one tbody on sort.
    if (stableRows && sorted.length)
      return [{ key: "hero-roster", rows: sorted }];
    // Several complete objects share a virtual block; every object occupies exactly one row.
    const blocks: TableGroup[] = [];
    for (let index = 0; index < sorted.length; index += 24)
      blocks.push({
        key: sorted[index].entity.key,
        rows: sorted.slice(index, index + 24),
      });
    return blocks;
  }, [filtered, activeSort, direction, locale, stableRows]);
  // A shop has hundreds of possible columns, but each item has only a few
  // values. Gather measurements from real cells in one pass. A column that
  // is absent on any row also needs a single sample of the missing value.
  const samples = useMemo(() => {
    const byKey = new Map<
      string,
      { texts: Set<string>; count: number; numeric: boolean; scored: number }
    >();
    for (const entry of entries) {
      for (const [key, field] of entry.fieldsByKey) {
        if (!visible.has(key)) continue;
        let sample = byKey.get(key);
        if (!sample) {
          sample = { texts: new Set(), count: 0, numeric: false, scored: 0 };
          byKey.set(key, sample);
        }
        sample.count++;
        const value = field.sortValue;
        if (typeof value === "number") sample.scored++;
        sample.numeric ||= typeof value === "number" || Array.isArray(value);
        const text =
          typeof field.value === "string" || typeof field.value === "number"
            ? String(field.value)
            : Array.isArray(value)
              ? value.join(" / ")
              : String(value ?? "—");
        for (const candidate of field.samples ?? [text])
          sample.texts.add(
            formatCatalogNumberText(candidate, preferences.decimals[key]),
          );
      }
    }
    for (const sample of byKey.values())
      if (sample.count < entries.length) sample.texts.add("—");
    return byKey;
  }, [entries, visible, preferences.decimals]);
  // A saved column can be absent in this release or only available when ranked.
  const ordered = useMemo(() => {
    const available = new Set([
      "entity",
      "category",
      ...fields.map((field) => field.key),
    ]);
    return selected.filter((key) => available.has(key));
  }, [fields, selected]);
  const frozenCount =
    preferences.frozenThrough === null
      ? 0
      : Math.max(0, ordered.indexOf(preferences.frozenThrough ?? ordered[0])) +
        1;
  const columns = useMemo<GroupedTableColumn<TableGroup, TableRow>[]>(() => {
    // The sort icon (size-3) and gap-1 occupy four spacing units together.
    const headerSample = (name: string) => (
      <span className="inline-block pr-4">{name}</span>
    );
    const compactDamage =
      kind === "ability" && selected.includes(calcKey("effectiveDps"));
    const compactNames: Record<string, string> = compactDamage
      ? {
          [calcKey("damage")]: t("输出分"),
          [calcKey("dps")]: "DPS",
          [calcKey("effectiveDps")]: t("净 DPS"),
          [calcKey("totalDamage")]: locale === "en" ? t("总量") : t("总伤害"),
        }
      : {};
    const header = (key: string, name: string) => {
      const active = key === activeSort;
      const index = ordered.indexOf(key);
      const sort = (order: "asc" | "desc") => {
        const url = new URL(window.location.href);
        url.searchParams.set("sort", key);
        url.searchParams.set("order", order);
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      };
      return (
        <CatalogTableHeader
          columnKey={key}
          name={name}
          compactName={
            compactNames[key] === name ? undefined : compactNames[key]
          }
          descendingFirst={kind === "ability" && isCalculatedColumn(key)}
          active={active}
          direction={direction}
          ready={columnReady(key)}
          frozen={index < frozenCount}
          onFreeze={() => preferences.setFrozenThrough(key)}
          onUnfreeze={() => preferences.setFrozenThrough(null)}
          numeric={samples.get(key)?.numeric ?? false}
          decimals={preferences.decimals[key]}
          canMoveLeft={index > 0}
          canMoveRight={index < ordered.length - 1}
          onSort={sort}
          onHide={() => {
            preferences.save(selected.filter((value) => value !== key));
            if (key === sortKey) resetSort();
          }}
          onMove={(offset) => {
            const target = ordered[index + offset];
            if (!target) return;
            const next = selected.filter((value) => value !== key);
            next.splice(next.indexOf(target) + (offset > 0 ? 1 : 0), 0, key);
            preferences.save(next);
          }}
          onReorder={(target, after) => {
            const next = selected.filter((value) => value !== key);
            const position = next.indexOf(target);
            if (position < 0) return;
            next.splice(position + (after ? 1 : 0), 0, key);
            preferences.save(next);
          }}
          onDecimals={(digits) => preferences.setDecimals(key, digits)}
        />
      );
    };
    const allColumns: GroupedTableColumn<TableGroup, TableRow>[] = [
      {
        key: "entity",
        header: header("entity", t("对象")),
        headerWidthSample: headerSample(t("对象")),
        headerProps: {
          className: headerStyles.column,
          "data-catalog-column": "entity",
          "aria-sort":
            activeSort === "entity"
              ? direction === "asc"
                ? "ascending"
                : "descending"
              : "none",
        },
        width: 180,
        widthSample: entries[0] && (
          <span
            className={compactDamage ? "block max-sm:max-w-20" : "contents"}
          >
            <EntityReferenceWidthSample
              entity={entries[0].entity}
              names={entries.map((entry) => entry.entity.name)}
            />
          </span>
        ),
        fitContent: true,
        maxContentWidth: 220,
        render: (entry) => (
          <>
            {kind === "hero" && (
              <input
                type="checkbox"
                className="mr-1 align-middle"
                aria-label={t("对比") + " " + entry.entity.name}
                checked={pinned.includes(entry.entity.key)}
                onChange={(e) => {
                  const id = entry.entity.key;
                  if (e.target.checked) setPinned([...pinned, id]);
                  else {
                    setPinned(pinned.filter((key) => key !== id));
                    if (pinned.length === 1) setOnlyPinned(false);
                  }
                }}
              />
            )}
            <EntityReference
              entity={entry.entity}
              preview={entry.preview}
              inline
            />
          </>
        ),
      },
      {
        key: "category",
        header: header("category", t("分类")),
        headerWidthSample: headerSample(t("分类")),
        headerProps: {
          className: headerStyles.column,
          "data-catalog-column": "category",
          "aria-sort":
            activeSort === "category"
              ? direction === "asc"
                ? "ascending"
                : "descending"
              : "none",
        },
        width: 120,
        widthSample: (
          <TextWidthSample
            texts={[...new Set(entries.map((entry) => entry.category))]}
          />
        ),
        fitContent: true,
        render: (entry) => entry.category,
      },
      ...fields.map(({ key, name }) => ({
        key,
        header: name,
        renderHeader: () => header(key, name),
        headerGroup:
          kind === "hero" && key.startsWith("role:")
            ? { key: "roles", label: t("角色") }
            : undefined,
        headerWidthSample: headerSample(name),
        headerProps: {
          className: headerStyles.column,
          "data-catalog-column": key,
          "aria-sort":
            activeSort === key
              ? direction === "asc"
                ? ("ascending" as const)
                : ("descending" as const)
              : ("none" as const),
        },
        mergeKey: (entry: TableRow) =>
          entry.fieldsByKey.has(key)
            ? undefined
            : `${columnReady(key) ? "missing" : "pending"}:${entry.entity.key}`,
        widthSample:
          key === "purpose" ||
          key === "strength" ||
          (kind === "ability" &&
            !columnReady(key)) ? undefined : isCalculatedColumn(key) ? (
            <>
              <span
                className={
                  compactNames[key]
                    ? "block pr-4 text-[10px] font-medium max-sm:max-w-12"
                    : "block pr-4 text-[10px] font-medium"
                }
              >
                {name}
              </span>
              <span
                className={
                  key === calcKey("effectiveDps") ? "block sm:pr-9" : "contents"
                }
              >
                <TextWidthSample
                  tabular
                  texts={Array.from(samples.get(key)?.texts ?? ["—"])}
                />
              </span>
            </>
          ) : key === damageTypeColumn ||
            (kind === "ability" && key === "owners") ? (
            <span
              className={
                key === "owners"
                  ? "inline-block pr-6"
                  : compactDamage
                    ? "inline-block min-w-20 pr-8"
                    : "inline-block pr-8"
              }
            >
              <TextWidthSample
                texts={Array.from(samples.get(key)?.texts ?? ["—"])}
              />
            </span>
          ) : (
            <TextWidthSample
              tabular
              texts={Array.from(samples.get(key)?.texts ?? ["—"])}
            />
          ),
        fitContent: key !== "purpose" && key !== "strength",
        maxContentWidth: key.startsWith("effect:")
          ? 152
          : key === "description"
            ? 360
            : key === "owners" || key === "roles"
              ? 480
              : 240,
        width:
          key === "description"
            ? 360
            : key === "purpose" || key === "strength"
              ? 164
              : key === "roles" || key === "owners"
                ? 240
                : 120,
        render: (entry: TableRow) => (
          <CatalogField
            field={entry.fieldsByKey.get(key)}
            decimals={preferences.decimals[key]}
            ready={columnReady(key)}
          />
        ),
      })),
    ];
    const byKey = new Map(allColumns.map((column) => [column.key, column]));
    return selected.flatMap((key) => {
      const column = byKey.get(key);
      return column ? [column] : [];
    });
  }, [
    entries,
    locale,
    samples,
    fields,
    ordered,
    frozenCount,
    kind,
    activeSort,
    direction,
    t,
    selected,
    preferences,
    sortKey,
    pinned,
    columnReady,
  ]);
  const rowOrder = stableRows
    ? "roster"
    : JSON.stringify([activeSort, direction, condition, pinned, onlyPinned]);
  const tableLayout = `${rowOrder}:${basis}:${selected.join("|")}`;
  // A small roster is one keyed block. Refresh its cells in place when the
  // manifest or values arrive, keeping both SSR rows and in-progress batches.
  const rowWindow = stableRows ? `${identity}:${locale}` : windowIdentity;
  const scores = ordered.filter(
    (key) => isCalculatedColumn(key) && !isOutputColumn(key),
  );
  return (
    <div
      data-entity-catalog-table=""
      data-catalog-table-ready={
        ready &&
        Boolean(attributes.data) &&
        selectedExtraFields.every((field) =>
          attributeValues.loaded?.has(field.key),
        )
      }
    >
      <CatalogTableColumnSettings
        kind={kind}
        options={options}
        scoped={Boolean(abilityPlan?.profile)}
        selected={selected}
        loading={attributes.loading}
        failed={attributes.failed || attributeValues.failed}
        retry={
          attributes.failed || attributeValues.stale
            ? attributes.retry
            : attributeValues.retry
        }
        saveFailed={preferences.saveFailed}
        onChange={(next) => {
          preferences.save(next);
          if (!next.includes(sortKey)) resetSort();
        }}
        onReset={() => {
          preferences.save(null);
          resetSort();
        }}
      />
      {kind === "ability" &&
        selectedExtraFields.some((field) => isCalculatedColumn(field.key)) && (
          <AbilityRatingInfo
            basis={attributes.data?.benchmark ? basis : undefined}
            onBasis={(next) => {
              const url = new URL(window.location.href);
              if (next === "fixed") url.searchParams.set("basis", next);
              else url.searchParams.delete("basis");
              window.history.replaceState(
                null,
                "",
                url.pathname + url.search + url.hash,
              );
            }}
            level={purposeFilter?.level ?? "max"}
            columns={ordered}
            coverage={
              scores.length === 1 && columnReady(scores[0])
                ? {
                    count: samples.get(scores[0])?.scored ?? 0,
                    total: entries.length,
                  }
                : undefined
            }
          />
        )}
      {kind === "hero" && (
        <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <SearchInput
            type="search"
            value={condition}
            onQuery={setCondition}
            className="h-7 w-56 bg-white/5 px-2"
            aria-label={t("按可见数值列筛选")}
            placeholder={t("力量成长>=3，移速>=300")}
          />
          {filters === null ? (
            <span role="alert">
              {t("请用可见列名、比较符和数值，逗号分隔。")}
            </span>
          ) : (
            condition && (
              <span>
                {filtered.length} / {entries.length}
              </span>
            )
          )}
          {pinned.length > 0 && (
            <>
              <button
                type="button"
                className="text-[#e4c584]"
                aria-pressed={onlyPinned}
                onClick={() => setOnlyPinned(!onlyPinned)}
              >
                {t(onlyPinned ? "显示全部" : "只看对比")} · {pinned.length}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinned([]);
                  setOnlyPinned(false);
                }}
              >
                {t("清空对比")}
              </button>
            </>
          )}
        </div>
      )}
      <GroupedTable
        key={abilityPlan?.profile}
        liveBlock={stableRows}
        windowIdentity={rowWindow && `${rowWindow}:${tableLayout}`}
        groups={groups}
        columns={columns}
        identity={`${identity}:${tableLayout}:${attributes.data?.resourceId ?? "attributes-loading"}:${[...(attributeValues.loaded ?? [])].join("|")}`}
        rowHeightIdentity={`${identity}:${selected.join("|")}`}
        label={label}
        rowKey={rowKey}
        rowProps={rowProps}
        fitWidth
        windowColumns
        focusedColumn={activeSort}
        frozenCount={frozenCount}
        empty={
          <p className="py-16 text-center text-sm text-[var(--text-muted)]">
            {t("没有符合条件的结果。")}
          </p>
        }
      />
    </div>
  );
}
