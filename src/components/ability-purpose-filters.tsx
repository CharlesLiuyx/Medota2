"use client";

import { useId, useState } from "react";
import { Search, X } from "lucide-react";
import { useTranslations } from "@/i18n/provider";
import { RECIPIENTS } from "@/domain/ability-purpose/model";
import {
  DEFAULT_PURPOSE,
  type PurposeFilter,
} from "@/domain/ability-purpose/filter";
import {
  PURPOSE_PATHS,
  PURPOSE_ROLES,
  PURPOSE_TAGS,
  PATH_KEYS,
  PURPOSE_KEYS,
  ROLE_KEYS,
  type PurposeTag,
} from "@/domain/ability-purpose/taxonomy";
import {
  METRIC_KEYS,
  STRENGTH_METRICS,
  STRENGTH_EXCLUSIONS,
} from "@/domain/ability-purpose/strength";
import { CompactFilterMenu } from "./ui/compact-filter-menu";
import { CompactSelect } from "./ui/compact-select";
import { useCatalogView } from "./catalog-view-switch";
import { RoleMark, roleStyle } from "./ability-purpose";

type Change = (data: FormData, composing: boolean) => void;
interface Controls {
  filter?: PurposeFilter;
  facets?: Record<string, string>;
  onChange: Change;
}

function edit(
  form: HTMLFormElement | null,
  onChange: Change,
  modify: (data: FormData) => void,
) {
  if (!form) return;
  const data = new FormData(form);
  modify(data);
  onChange(data, false);
}

function TagChoices({
  selected,
  onChange,
}: {
  selected: PurposeTag[];
  onChange: Change;
}) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const phrase = query.trim().toLocaleLowerCase();
  const choices = PURPOSE_KEYS.filter(
    (key) =>
      !phrase ||
      t(PURPOSE_TAGS[key].label).toLocaleLowerCase().includes(phrase),
  );
  const id = useId();
  return (
    <>
      <div className="sticky -top-1 z-10 flex items-center gap-2 bg-[#171e25] p-1.5">
        <Search aria-hidden className="size-3.5 text-[var(--text-muted)]" />
        <input
          id={id}
          type="search"
          value={query}
          placeholder={t("搜索效果标签")}
          aria-label={t("搜索效果标签")}
          className="h-7 min-w-0 flex-1 bg-transparent text-xs"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          onCompositionStart={(event) => event.stopPropagation()}
          onCompositionEnd={(event) => event.stopPropagation()}
        />
        {selected.length > 0 && (
          <button
            className="text-[11px] text-[#dfc284]"
            type="button"
            onClick={(event) =>
              edit(event.currentTarget.form, onChange, (data) =>
                data.delete("tag"),
              )
            }
          >
            {t("清除标签")}
          </button>
        )}
      </div>
      {choices.length === 0 && (
        <p className="p-3 text-xs">{t("没有符合的标签。")}</p>
      )}
      {[...ROLE_KEYS, null].map((role) => {
        const list = choices.filter((key) => PURPOSE_TAGS[key].role === role);
        if (!list.length) return null;
        return (
          <fieldset key={role ?? "modifier"} className="mb-1">
            <legend className="px-2 pt-2 text-[11px]">
              {role ? <RoleMark role={role} /> : t("作用条件与范围")}
            </legend>
            <div className="grid grid-cols-2">
              {list.map((key) => {
                const { id, label } = PURPOSE_TAGS[key];
                return (
                  <label
                    className="compact-menu-option"
                    key={id}
                    data-selected={selected.includes(key)}
                  >
                    <input
                      className="compact-menu-checkbox"
                      type="checkbox"
                      checked={selected.includes(key)}
                      value={id}
                      onChange={(event) => {
                        const input = event.currentTarget;
                        edit(input.form, onChange, (data) => {
                          data.delete("tag");
                          for (const current of selected)
                            if (current !== key)
                              data.append("tag", PURPOSE_TAGS[current].id);
                          if (input.checked) data.append("tag", id);
                        });
                      }}
                    />
                    {t(label)}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </>
  );
}

export function AbilityPurposeFilters({
  filter = DEFAULT_PURPOSE,
  onChange: apply,
  facets = {},
}: Controls) {
  const t = useTranslations();
  const table = useCatalogView() === "table";
  const [openTags, setOpenTags] = useState(false);
  const onChange: Change = (data, composing) => {
    // A level left behind after clearing the last comparison would itself
    // enable purpose filtering and hide rows from the unfiltered catalog.
    if (
      !data.get("metric") &&
      (!table || !["purpose", "tag", "path"].some((key) => data.get(key)))
    )
      data.delete("level");
    apply(data, composing);
  };
  const change = (event: React.ChangeEvent<HTMLInputElement>) =>
    edit(event.currentTarget.form, onChange, () => {});
  const remove = (form: HTMLFormElement | null, name: string, value: string) =>
    edit(form, onChange, (data) => {
      const keep = data.getAll(name).filter((v) => v !== value);
      data.delete(name);
      keep.forEach((v) => data.append(name, v));
    });
  const selected = [
    ...filter.paths.map((key) => ({
      name: "path",
      id: key,
      label: t(PURPOSE_PATHS[key]),
    })),
    ...filter.tags.map((key) => ({
      name: "tag",
      id: PURPOSE_TAGS[key].id,
      label: t(PURPOSE_TAGS[key].label),
    })),
  ];
  return (
    <div
      data-purpose-controls
      className="flex w-full flex-wrap items-center gap-x-1 gap-y-1 border-t border-white/[.065] pt-1 text-[11px] sm:gap-y-1.5 sm:pt-2"
    >
      <fieldset className="flex min-w-0 flex-wrap items-center gap-1">
        <legend className="sr-only">{t("作用")}</legend>
        <span aria-hidden className="mr-1 text-[var(--text-muted)]">
          {t("作用")}
        </span>
        {ROLE_KEYS.map((role) => (
          <label
            key={role}
            style={roleStyle(role)}
            title={t(PURPOSE_ROLES[role].path)}
            className="purpose-option"
            data-selected={filter.roles.includes(role)}
          >
            <input
              className="sr-only"
              type="checkbox"
              name="purpose"
              value={role}
              checked={filter.roles.includes(role)}
              onChange={change}
            />
            <RoleMark role={role} />
          </label>
        ))}
        <label className="ml-1 flex min-h-7 cursor-pointer items-center gap-1.5 px-1.5 text-[var(--text-secondary)] focus-within:outline focus-within:outline-[#e4c584]">
          <input
            className="compact-menu-checkbox"
            type="checkbox"
            name="primary"
            value="1"
            checked={filter.primary}
            onChange={change}
          />
          {t("只看主作用")}
        </label>
      </fieldset>
      <CompactFilterMenu title={t("推塔与战术")} count={filter.paths.length}>
        {PATH_KEYS.map((path) => (
          <label
            key={path}
            className="compact-menu-option"
            data-selected={filter.paths.includes(path)}
          >
            <input
              type="checkbox"
              name="path"
              className="compact-menu-checkbox"
              value={path}
              onChange={change}
              checked={filter.paths.includes(path)}
            />
            {t(PURPOSE_PATHS[path])}
          </label>
        ))}
      </CompactFilterMenu>
      {filter.tags.map((tag) => (
        <input
          key={tag}
          type="hidden"
          name="tag"
          value={PURPOSE_TAGS[tag].id}
        />
      ))}
      <CompactFilterMenu
        title={t("效果标签")}
        trigger={t("效果标签")}
        count={filter.tags.length}
        onOpen={() => setOpenTags(true)}
        className="purpose-menu"
      >
        {openTags && <TagChoices selected={filter.tags} onChange={onChange} />}
      </CompactFilterMenu>
      <CompactSelect
        label={t("匹配方式")}
        hideLabel
        name="match"
        value={filter.match}
        onChange={(data, composing) => {
          if (data.get("match") !== "cast") data.delete("target");
          onChange(data, composing);
        }}
      >
        <option value="any">{t("同类任一")}</option>
        <option value="all">{t("同一配置全部满足")}</option>
        <option value="cast">{t("一次施放同时生效")}</option>
      </CompactSelect>
      {filter.match === "cast" && (
        <CompactSelect
          label={t("生效目标")}
          hideLabel
          name="target"
          value={filter.recipient ?? ""}
          onChange={onChange}
        >
          <option value="">{t("全部目标")}</option>
          {Object.entries(RECIPIENTS).map(([key, label]) => (
            <option key={key} value={key}>
              {t(label)}
            </option>
          ))}
        </CompactSelect>
      )}
      <CompactSelect
        label={t("作用配置")}
        hideLabel
        name="scope"
        value={filter.scope}
        onChange={onChange}
        disabled={!!filter.metric && filter.scope === "base"}
      >
        <option value="base">{t("基础配置")}</option>
        <option value="scepter">{t("只带神杖")}</option>
        <option value="shard">{t("只带魔晶")}</option>
        <option value="both">{t("神杖和魔晶")}</option>
        <option value="upgraded">{t("包括升级和天赋")}</option>
      </CompactSelect>
      <CompactSelect
        name="metric"
        label={t("强度排序")}
        value={filter.metric ?? ""}
        onChange={onChange}
        disabled={filter.scope !== "base"}
      >
        <option value="">{t("默认顺序")}</option>
        {METRIC_KEYS.map((key) => (
          <option key={key} value={key}>
            {t(STRENGTH_METRICS[key].label)}
          </option>
        ))}
      </CompactSelect>
      {(filter.metric ||
        filter.level !== "max" ||
        (table &&
          !!(
            filter.roles.length ||
            filter.tags.length ||
            filter.paths.length
          ))) && (
        <CompactSelect
          label={t("技能等级")}
          name="level"
          value={filter.level}
          onChange={onChange}
        >
          <option value="max">{t("满级")}</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {t("{level} 级", { level: n })}
            </option>
          ))}
        </CompactSelect>
      )}
      {filter.scope !== "base" && (
        <span className="text-[var(--text-muted)]">
          {t("切回基础配置后可查看强度榜。")}
        </span>
      )}
      {!!selected.length && (
        <div className="flex w-full flex-wrap gap-1.5" data-selected-effects>
          {selected.map(({ name, id, label }) => (
            <button
              type="button"
              key={id}
              onClick={(event) => remove(event.currentTarget.form, name, id)}
              aria-label={t("移除{label}", { label })}
              className="inline-flex min-h-6 items-center gap-1 rounded-sm bg-[#c3d3df]/10 px-2 text-[#d0dce5] hover:bg-white/20"
            >
              {label}
              <X aria-hidden className="size-3" />
            </button>
          ))}
        </div>
      )}
      {filter.match === "cast" && (
        <p className="w-full text-[var(--text-secondary)]">
          {t("仅收录已核对的同一目标、同一阶段效果。")}
        </p>
      )}
      {!!Object.keys(facets).length &&
        (!filter.facet || Object.hasOwn(facets, filter.facet)) && (
          <CompactSelect
            name="facet"
            label={t("命石")}
            value={filter.facet ?? ""}
            onChange={onChange}
          >
            <option value="">{t("任一合法命石")}</option>
            {Object.entries(facets).map(([key, name]) => (
              <option key={key} value={key}>
                {t(name)}
              </option>
            ))}
          </CompactSelect>
        )}
      {filter.facet && !Object.hasOwn(facets, filter.facet) && (
        <>
          <input name="facet" type="hidden" value={filter.facet} />
          <p className="w-full text-[var(--status-warning)]">
            {t("本版没有对应的命石选项。")}
            <button
              type="button"
              className="ml-2 underline"
              onClick={(event) =>
                remove(event.currentTarget.form, "facet", filter.facet!)
              }
            >
              {t("移除命石条件")}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

export function StrengthContext({
  filter,
  counts,
  version,
}: {
  filter: PurposeFilter;
  counts?: Record<string, number>;
  version: string;
}) {
  const t = useTranslations();
  if (!filter.metric) return null;
  const metric = STRENGTH_METRICS[filter.metric];
  const candidates = counts
    ? Object.values(counts).reduce((n, v) => n + v, 0)
    : 0;
  const target =
    metric.input === "structure"
      ? t("同一建筑一次命中，仅乘建筑系数，未扣建筑减免。")
      : metric.input === "heal"
        ? t("一名缺血足够的友军，仅计单次直接治疗。")
        : metric.input === "damage"
          ? t("一名敌方英雄，仅计指定一段的面板伤害，未扣减免。")
          : t("一名敌方英雄，指定段命中，无状态抗性、免疫或驱散。");
  return (
    <section
      data-strength-context
      className="my-2 border-l-2 border-[#cfb170]/70 bg-[#cfb170]/[.055] px-3 py-2 text-xs text-[var(--text-secondary)]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong className="text-[#ead5a7]">
          {t(metric.label)} · {t(metric.unit)}
        </strong>
        <span>
          {version} · {t("基础配置")} ·{" "}
          {filter.level === "max"
            ? t("满级")
            : t("{level} 级", { level: filter.level })}
        </span>
        {counts && (
          <span>
            {t("入榜 {total} / 候选 {candidates}", {
              total: counts.ranked,
              candidates,
            })}
          </span>
        )}
        {!counts?.ranked && <span>{t("当前筛选条件下暂无可比样本。")}</span>}
      </div>
      <p className="mt-1 text-[11px] leading-relaxed">
        {target} {t("只排已核实的样本。数值相同并列，缺值不入榜。")}
        {filter.metric === "stunCooldown" &&
          t("眩晕时长除以冷却时间，未计空放和施法间隔。")}
        {filter.metric === "stunMana" &&
          t("按每 100 点魔法折算，零消耗不参与。")}
      </p>
      {counts && candidates > counts.ranked && (
        <details className="mt-1 text-[11px]" data-strength-exclusions>
          <summary className="w-fit cursor-pointer text-[#d9bf91]">
            {t("查看 {count} 项未入榜原因", {
              count: candidates - counts.ranked,
            })}
          </summary>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(STRENGTH_EXCLUSIONS).map(
              ([key, label]) =>
                counts[key] > 0 && (
                  <li key={key}>
                    {t(label)} ·{" "}
                    <span className="tabular-nums text-white">
                      {counts[key]}
                    </span>
                  </li>
                ),
            )}
          </ul>
        </details>
      )}
    </section>
  );
}
