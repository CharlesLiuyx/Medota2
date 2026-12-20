"use client";
import { useLocale, useTranslations } from "@/i18n/provider";
import type { InventoryStatSource } from "@/domain/hero-inventory";
import { selectedHeroTalents } from "@/domain/hero-build";
import {
  abilityValueEffects,
  availableValueSources,
} from "@/presentation/ability-value-effects";
import type { HeroUpgrades } from "@/presentation/ability-upgrades";
import type { TooltipAbility } from "@/presentation/dota";
import { passiveEffects } from "@/presentation/hero-ability-stats";
import { supportsValueEffects } from "@/domain/attribute-rules";
import { ValueBounds } from "./value-bounds";
import { useHeroBuild } from "./hero-build-provider";

type Step = Pick<InventoryStatSource, "id" | "name" | "enName"> & {
  values: number[];
};
const number = (value: number) => String(Number(value.toFixed(4)));

export function ValueChanges({
  base,
  values,
  steps,
  level = 0,
  unit = "",
  preview = false,
}: {
  base: number[] | null;
  values: number[] | null;
  steps: Step[];
  level?: number;
  unit?: string;
  preview?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const render = (row: number[] | null, previous?: number[] | null) =>
    row ? (
      <span className="flex flex-wrap justify-end gap-x-1 tabular-nums">
        {row.map((v, index) => {
          const before = previous?.[Math.min(index, previous.length - 1)];
          const delta = before == null ? 0 : Number((v - before).toFixed(4));
          return (
            <span key={index} className="whitespace-nowrap">
              {index > 0 && <span className="text-white/40">/ </span>}
              <span
                className={
                  level === index + 1 && row.length > 1
                    ? "rounded-sm bg-[#e4c584]/15 px-1 font-bold text-[#f2d597]"
                    : undefined
                }
              >
                {number(v)}
                {unit}
              </span>
              {delta !== 0 && (
                <span
                  className={delta > 0 ? "text-[#97d6a2]" : "text-[#ffaaa2]"}
                >
                  {" "}
                  ({delta > 0 ? "+" : ""}
                  {number(delta)}
                  {unit})
                </span>
              )}
            </span>
          );
        })}
      </span>
    ) : (
      "—"
    );
  return (
    <div
      className="my-2 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-baseline gap-x-3 gap-y-1.5 text-xs"
      data-value-changes=""
    >
      <span className="text-[var(--text-secondary)]">{t("基础值")}</span>
      {render(base)}
      <strong className="text-[#e4c584]">
        {t(preview ? "升级预览" : "当前配置")}
      </strong>
      <strong data-value-result="">{render(values, base)}</strong>
      {steps.map((step, i) => (
        <div key={step.id} className="contents">
          <span className="text-[var(--text-secondary)]">
            {locale === "en" && step.enName ? step.enName : t(step.name)}
          </span>
          <span data-value-step={step.id}>
            {render(step.values, i ? steps[i - 1].values : base)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ValueSources({
  inputs,
  steps,
  additional,
}: {
  inputs: readonly string[];
  steps: Step[];
  additional?: Set<string>;
}) {
  const context = useHeroBuild();
  const t = useTranslations();
  const locale = useLocale();
  if (!context || !supportsValueEffects(context.sourceCommit)) return null;
  const showName = (s: { name: string; enName?: string }) =>
    locale === "en" && s.enName ? s.enName : t(s.name);
  const used = new Set(steps.map(showName));
  const names = new Set(Array.from(additional ?? [], (name) => t(name)));
  if (inputs.length && context.inventoryCatalog) {
    for (const entry of availableValueSources(
      context.inventoryCatalog,
      inputs,
      context.talents,
      context.build.selectedTalents,
      context.attackType,
    )) {
      const name = showName(entry);
      if (!used.has(name)) names.add(name);
    }
    for (const ability of context.abilities) {
      const name = ability.display_name;
      if (
        name &&
        !used.has(name) &&
        Object.values(passiveEffects[ability.internal_name] ?? {}).some((m) =>
          inputs.includes(m.kind + ":" + m.stat),
        )
      )
        names.add(name);
    }
  }
  if (!names.size) return null;
  return (
    <details className="mt-2 border-t border-white/10 pt-2">
      <summary className="cursor-pointer text-[#a5d3ff]">
        {t("其他可影响此值的来源")}
      </summary>
      <div className="mt-1 leading-relaxed">{[...names].join(" · ")}</div>
    </details>
  );
}

export function ValueScopeNote() {
  const context = useHeroBuild();
  const t = useTranslations();
  if (!context) return null;
  const unresolved = [
    ...selectedHeroTalents(context.build, context.talents)
      .filter((t) => t.coverage === "unmodeled")
      .map((t) => t.name),
    ...context.abilityProjection.unsupported.map(
      (id) =>
        context.abilities.find((a) => a.internal_name === id)?.display_name,
    ),
    ...(context.inventoryProjection?.statuses
      .filter((s) => s.coverage === "unmodeled")
      .map((s) => s.name) ?? []),
  ].filter(Boolean);
  return (
    <div className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
      {context.inventoryPending
        ? t("正在读取配装资料。")
        : t("按已核对的效果估算，未计入战斗触发和目标抗性。")}
      {unresolved.length > 0 && (
        <div className="text-[#e4c584]">
          {t("未计入")} · {unresolved.join(" · ")}
        </div>
      )}
    </div>
  );
}

// Mounted only inside the open portal. Inventory updates never subscribe the
// entire spellbook to the large status catalog.
export function AbilityValueDetail({
  source,
  field,
  label,
  level,
  upgrades,
  preview,
  unit,
}: {
  source: TooltipAbility;
  field: string;
  label: string;
  level: number;
  upgrades: HeroUpgrades;
  preview?: keyof HeroUpgrades;
  unit: string;
}) {
  const context = useHeroBuild();
  const t = useTranslations();
  const talents = context?.talents ?? [];
  const selected = context?.build.selectedTalents ?? [];
  const active = context ? selectedHeroTalents(context.build, talents) : [];
  const sources = [
    ...active.map((t) => ({ id: t.id, name: t.name, modifiers: t.effects })),
    ...(context?.abilityProjection.sources ?? []),
    ...(context?.inventoryProjection?.sources ?? []),
  ];
  const result = abilityValueEffects(source, field, {
    commit: context?.sourceCommit ?? null,
    upgrades: preview ? { ...upgrades, [preview]: true } : upgrades,
    talents,
    selected,
    sources,
  });
  return (
    <div
      data-value-card={field}
      className="w-[min(364px,calc(100vw-44px))] text-left text-xs font-normal"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <strong className="text-[#e4c584]">{label}</strong>
        <span className="text-[var(--text-secondary)]">
          {source.display_name} ·{" "}
          {level > 0 ? t("技能等级 {level}", { level }) : t("未学习")}
        </span>
      </div>
      <ValueChanges
        {...result}
        unit={unit}
        level={level}
        preview={!!preview && !upgrades[preview]}
      />
      {!context ? (
        <div>{t("可在英雄详情配置装备、天赋和状态。")}</div>
      ) : !result.supported ? (
        <div>{t("该版本的技能加成尚未核对。")}</div>
      ) : (
        <>
          {result.rule === "parameter" && (
            <div className="text-[var(--text-secondary)]">
              {t("此参数仅计算直接关联的天赋和升级。")}
            </div>
          )}
          <ValueBounds target={{ source, field, preview }} unit={unit} />
          <ValueSources
            inputs={result.stats.map((stat) => "flat:" + stat)}
            steps={result.steps}
            additional={result.alternatives}
          />
          <ValueScopeNote />
        </>
      )}
    </div>
  );
}
