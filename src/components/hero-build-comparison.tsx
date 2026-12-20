"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { selectedHeroTalents } from "@/domain/hero-build";
import { heroStatsAtLevel } from "@/presentation/hero-stats";
import { numbers } from "@/presentation/dota";
import { useLocale, useTranslations } from "@/i18n/provider";
import { useHeroBuild } from "./hero-build-provider";
import { PageInfoTooltip } from "./ui/page-info-tooltip";

const onHydrate = () => () => {};
export function BuildComparison({
  hero,
  current,
  sourceCommit,
}: {
  hero: Record<string, unknown>;
  current: ReturnType<typeof heroStatsAtLevel>;
  sourceCommit: string | null;
}) {
  const {
    build,
    inventory,
    inventoryCatalog,
    inventoryPending,
    statStages,
    talents,
    draftKey,
    readDraft,
    applyDraft,
    draftModifiers,
    loadStatusCatalog,
    statusCatalogLoaded,
    statusCatalogLoading,
    statusCatalogError,
  } = useHeroBuild()!;
  const persisted = useSyncExternalStore(
    onHydrate,
    () => {
      if (inventoryPending) return null;
      try {
        return sessionStorage.getItem(draftKey);
      } catch {
        return undefined;
      }
    },
    () => null,
  );
  const [override, setRaw] = useState<string | null | undefined>(undefined),
    [failed, setFailed] = useState(false);
  const raw = override === undefined ? persisted : override;
  const locale = useLocale(),
    t = useTranslations();
  const saved = useMemo(() => (raw ? readDraft(raw) : null), [raw, readDraft]);
  useEffect(() => {
    if (
      !inventoryPending &&
      raw &&
      !saved &&
      !statusCatalogLoaded &&
      !statusCatalogLoading &&
      !statusCatalogError
    )
      void loadStatusCatalog();
  }, [
    raw,
    inventoryPending,
    saved,
    statusCatalogLoaded,
    statusCatalogLoading,
    statusCatalogError,
    loadStatusCatalog,
  ]);
  function save(clear: boolean) {
    const next = clear
      ? null
      : JSON.stringify({ key: draftKey, build, inventory });
    try {
      if (next) sessionStorage.setItem(draftKey, next);
      else sessionStorage.removeItem(draftKey);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setRaw(next);
  }
  const base = saved?.build ?? build;
  const prior = heroStatsAtLevel(hero, base.level, sourceCommit, [
    ...selectedHeroTalents(base, talents).flatMap((talent) => talent.effects),
    ...(saved ? draftModifiers(saved) : statStages[0].modifiers),
  ]);
  return (
    <div className="mb-2 bg-black/15 px-1.5 py-1 text-[11px]">
      <div className="flex flex-wrap items-center gap-x-2 text-[#e4c584]">
        <span className="mr-auto text-[var(--text-secondary)]">
          {saved ? t("基线") + " Lv." + base.level : t("同级无装备和状态")}
        </span>
        <button type="button" className="py-1" onClick={() => save(false)}>
          {t("设为基线")}
        </button>
        {saved && (
          <button
            type="button"
            className="py-1"
            onClick={() => applyDraft(saved)}
          >
            {t("恢复基线")}
          </button>
        )}
        {raw && (
          <button type="button" className="py-1" onClick={() => save(true)}>
            {t("清除基线")}
          </button>
        )}
        <PageInfoTooltip label={t("方案对比")}>
          <p>
            {t(
              "基线保存在当前标签页，刷新后可恢复同版英雄的加点、装备与状态。数值按当前版本重新计算。",
            )}
          </p>
          <p>
            {t(
              "生命值和魔法值计入属性加成。点击面板中的属性名称查看计算依据。",
            )}
          </p>
          {saved && (
            <p>
              {saved.inventory.slots
                .map((s) => {
                  const item = inventoryCatalog?.items.find(
                    (i) => i.internalName === s?.item,
                  );
                  return locale === "en" ? item?.enName : item?.zhName;
                })
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </PageInfoTooltip>
      </div>
      {(failed || persisted === undefined) && (
        <p role="alert">{t("浏览器存储不可用，刷新后请重新核对基线。")}</p>
      )}
      {raw && !saved && !inventoryPending && (
        <p role="status">
          {t(
            statusCatalogLoading ? "正在核对状态…" : "基线不可用，请重新保存。",
          )}
        </p>
      )}
      <div
        className="flex flex-wrap justify-between gap-x-2 tabular-nums"
        aria-live="polite"
      >
        {(
          ["health", "mana", "damageMin", "armor", "movementSpeed"] as const
        ).map((key) => {
          const a = prior[key],
            b = current[key];
          if (
            a === null ||
            b === null ||
            (!saved && key !== "health" && key !== "mana")
          )
            return null;
          const diff = Number((b - a).toFixed(6));
          const label = {
            health: "生命值",
            mana: "魔法值",
            damageMin: "最低攻击力",
            armor: "护甲",
            movementSpeed: "移动速度",
          }[key];
          return (
            <span
              key={key}
              data-build-compare={key}
              className="whitespace-nowrap"
            >
              {t(label)} {numbers(a, locale)} →{" "}
              <strong>{numbers(b, locale)}</strong>{" "}
              <span className={diff < 0 ? "text-[#eea092]" : "text-[#9bcb9f]"}>
                ({diff > 0 ? "+" : ""}
                {numbers(diff, locale)})
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
