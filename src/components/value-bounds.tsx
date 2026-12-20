"use client";
import { useEffect, useState } from "react";
import type {
  BoundTarget,
  ValueBound,
  valueBounds,
} from "@/presentation/value-bounds";
import { supportsValueEffects } from "@/domain/attribute-rules";
import { useLocale, useTranslations } from "@/i18n/provider";
import { useHeroBuild } from "./hero-build-provider";
import type { BoundsClient } from "./value-bounds-client";

function Witness({ point }: { point: ValueBound }) {
  const t = useTranslations(),
    locale = useLocale();
  const { state, projection } = point.inventory;
  const parts = [
    ...point.skills.map((s) =>
      t("{name} {rank}级", { name: s.name, rank: s.rank }),
    ),
    ...point.talents.map((t) => t.name),
  ];
  const entries = new Map<string, number>();
  for (const s of projection.sources) {
    let name = locale === "en" && s.enName ? s.enName : t(s.name);
    const slot = s.id.startsWith("slot:")
      ? state.slots[Number(s.id.slice(5))]
      : null;
    const item = slot
      ? projection.equipped.find((i) => i.internalName === slot.item)
      : s.id === "neutral"
        ? projection.neutral
        : null;
    const mode = item?.choices.find(
      (c) => c.id === (slot ?? state.neutral)?.choice,
    );
    if (mode) name += " (" + t(mode.label) + ")";
    const level = state.statusLevels?.[s.id.slice(7)];
    if (
      level &&
      (projection.statuses.find((status) => s.id === "status:" + status.id)
        ?.levels?.length ?? 1) > 1
    )
      name = t("{name} {rank}级", { name, rank: level });
    if (s.id === "neutral" || s.id === "enchantment")
      name +=
        " T" + (s.id === "neutral" ? state.neutral?.tier : state.neutralTier);
    entries.set(name, (entries.get(name) ?? 0) + 1);
  }
  for (const [name, n] of entries) parts.push(name + (n > 1 ? " ×" + n : ""));
  if (state.curio) parts.push(t("珍品强化"));
  if (state.baubleRecrafts)
    parts.push(t("重铸 {count} 次", { count: state.baubleRecrafts }));
  return (
    <div className="mt-1 leading-relaxed text-[var(--text-secondary)]">
      {parts.length
        ? [...parts, ...point.branches].join(" · ")
        : t("无需额外配置")}
    </div>
  );
}
type Answer = {
  client: BoundsClient;
  key: string;
  result?: ReturnType<typeof valueBounds>;
};
export function ValueBounds({
  target,
  unit = "",
}: {
  target: BoundTarget;
  unit?: string;
}) {
  const t = useTranslations();
  const context = useHeroBuild();
  const client = context?.bounds;
  const [answer, setAnswer] = useState<Answer>();
  const [retry, setRetry] = useState(0);
  const key =
    "stat" in target
      ? target.stat
      : [target.source.internal_name, target.field, target.preview].join(":");
  const supported = context && supportsValueEffects(context.sourceCommit);
  const load = context?.loadStatusCatalog;
  const needsStatus =
    supported &&
    context.inventoryCatalog &&
    !context.statusCatalogLoaded &&
    !context.statusCatalogLoading &&
    !context.statusCatalogError;
  useEffect(() => {
    if (!needsStatus || !load) return;
    const timer = setTimeout(() => void load(), 120);
    return () => clearTimeout(timer);
  }, [needsStatus, load]);
  useEffect(() => {
    if (!client) return;
    let alive = true;
    client.get(target).then(
      (result) => {
        if (alive) setAnswer({ client, key, result });
      },
      () => {
        if (alive) setAnswer({ client, key });
      },
    );
    return () => {
      alive = false;
    };
  }, [client, key, target, retry]);
  if (!supported) return null;
  const current =
    answer?.client === client && answer?.key === key ? answer : null;
  if (
    context.statusCatalogError ||
    context.inventoryFailure ||
    (current?.result === undefined && current)
  ) {
    return (
      <div className="text-[#e4c584]">
        {t("极值计算暂不可用。")}{" "}
        {context.inventoryFailure ?? (
          <button
            type="button"
            onClick={() => {
              if (context.statusCatalogError) void load?.();
              else setRetry((n) => n + 1);
            }}
          >
            {t("重试")}
          </button>
        )}
      </div>
    );
  }
  // Keep the charts below the disclosure stationary as the worker responds.
  if (!current)
    return (
      <div className="mt-2 min-h-[77px] border-t border-white/10 pt-2">
        {t("正在计算各等级的数值范围…")}
      </div>
    );
  if (!current.result) return <div>{t("此数值的合法组合尚未核对。")}</div>;
  return (
    <div
      className="mt-2 border-t border-white/10 pt-2 text-xs"
      data-value-bounds={key}
    >
      <div className="mb-1 text-[var(--text-secondary)]">
        {t("已建模范围 · 英雄 1–30 级")}
        {[current.result.low, current.result.high].some(
          (p) => p.inventory.state.baubleRecrafts === 100,
        ) && (
          <div className="text-[#e4c584]">
            {t("重铸按模拟器上限 100 次计算，实战上限未核实。")}
          </div>
        )}
      </div>
      {(["low", "high"] as const).map((side) => {
        const point = current.result![side];
        return (
          <details key={side} data-bound={side}>
            <summary className="cursor-pointer py-1 text-[#a5d3ff]">
              {t(side === "low" ? "最低值" : "最高值")}{" "}
              <strong className="text-white tabular-nums">
                {Number(point.value.toFixed(4))}
                {unit}
              </strong>{" "}
              · {t("英雄等级 {level}", { level: point.level })}
            </summary>
            <Witness point={point} />
          </details>
        );
      })}
    </div>
  );
}
