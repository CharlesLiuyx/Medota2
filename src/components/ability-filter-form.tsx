"use client";
import type { ReactNode } from "react";
import { useLocale } from "@/i18n/provider";
import { useTranslations } from "@/i18n/provider";
import { CompactSelect } from "./ui/compact-select";
import { AbilityPurposeFilters } from "./ability-purpose-filters";
import { relationLabel } from "@/presentation/dota";
import { useFilterEvents } from "./use-live-catalog";
import { CatalogSearchField } from "./catalog-header";
import type { AbilityFilters } from "@/server/services/ability-filters";
export function AbilityFilterForm({
  facets,
  filters,
  status,
  onChange,
  onClear,
  heroes = [],
}: {
  status?: ReactNode;
  filters: AbilityFilters;
  facets?: Record<string, string>;
  onChange: (data: FormData, composing: boolean) => void;
  onClear: () => void;
  heroes?: Array<{
    slug: string;
    zhName: string;
    enName: string;
  }>;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const events = useFilterEvents(onChange);
  return (
    <form
      autoComplete="off"
      onCompositionStart={events.onCompositionStart}
      onCompositionEnd={events.onCompositionEnd}
      onSubmit={events.onSubmit}
      action="/abilities"
      className="contents"
    >
      <div className="ability-basic-filters w-full min-w-0 sm:w-auto lg:ml-auto">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <input type="hidden" name="lang" value={locale} />
          <input type="hidden" name="behavior" value={filters.behavior} />
          <input type="hidden" name="damage" value={filters.damage} />
          <CatalogSearchField
            label={t("搜索技能")}
            className="grow basis-[55%] sm:w-60 sm:flex-none sm:basis-auto"
            clearLabel={
              filters.purpose ||
              filters.q ||
              filters.status !== "current" ||
              filters.hero ||
              filters.behavior ||
              filters.damage ||
              filters.relation !== "all" ||
              filters.upgrade !== "all"
                ? t("清除全部")
                : undefined
            }
            onClear={onClear}
          >
            <input
              name="q"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={filters.q}
              onChange={events.onFieldChange}
              maxLength={100}
              placeholder={t("搜索技能名称、拼音或别称…")}
              className="h-8 w-full bg-transparent pl-7 pr-2 text-xs placeholder:text-[var(--text-muted)]"
            />
          </CatalogSearchField>
          {status}
          <CompactSelect
            onChange={onChange}
            name="status"
            label={t("状态")}
            value={filters.status}
          >
            <option value="current">{t("当前技能")}</option>
            <option value="active">{t("独立技能")}</option>
            <option value="unverified">{t("作用待核")}</option>
            <option value="retired">{t("本版不可用")}</option>
            <option value="indirect">{t("关联技能")}</option>
            <option value="defined_unbound">{t("其他技能")}</option>
            <option value="template">{t("技能模板")}</option>
            <option value="deprecated">{t("历史技能")}</option>
            <option value="all">{t("全部")}</option>
          </CompactSelect>
          <CompactSelect
            onChange={onChange}
            name="relation"
            label={t("关系")}
            value={filters.relation}
          >
            <option value="all">{t("全部关系")}</option>
            {[
              "loadout",
              "talent",
              "draft",
              "facet",
              "linked",
              "sub_ability",
              "upgrade_granted",
              "declared_in_hero_file",
            ].map((value) => (
              <option key={value} value={value}>
                {relationLabel(value, locale)}
              </option>
            ))}
          </CompactSelect>
          <CompactSelect
            onChange={onChange}
            name="upgrade"
            label={t("升级")}
            value={filters.upgrade}
          >
            <option value="all">{t("全部")}</option>
            <option value="scepter">{t("阿哈利姆神杖")}</option>
            <option value="shard">{t("阿哈利姆魔晶")}</option>
            <option value="granted">{t("升级解锁技能")}</option>
          </CompactSelect>
          <CompactSelect
            onChange={onChange}
            name="hero"
            label={t("英雄")}
            value={filters.hero}
          >
            <option value="">{t("全部英雄")}</option>
            {heroes.map((hero) => (
              <option key={hero.slug} value={hero.slug}>
                {filters.lang === "en" ? hero.enName : hero.zhName}
              </option>
            ))}
          </CompactSelect>
        </div>
        {filters.q.trim() && (
          <span className="mt-1.5 block break-words text-[11px] text-[var(--text-secondary)] [contain:inline-size]">
            {t(
              "仅检索技能名称、别称与所属英雄。驱散等机制需核对技能说明，未标注的效果未知。",
            )}
          </span>
        )}
      </div>
      <AbilityPurposeFilters
        filter={filters.purpose}
        facets={facets}
        onChange={onChange}
      />
    </form>
  );
}
