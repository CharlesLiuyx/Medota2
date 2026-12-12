"use client";

import { memo, useMemo } from "react";
import { gameLocale } from "@/i18n/config";
import { useLocale, useTranslations } from "@/i18n/provider";
import { MapGaps } from "./map-gaps";
import { campCompositionLabel, mapPointLabel } from "@/presentation/map-labels";
import {
  campGroups,
  clockText,
  goldText,
  groupExperience,
  groupGold,
  xpText,
} from "@/domain/map/economy";
import type { MapPoint, MapViewData } from "@/domain/map/schema";

export const CampHoverCard = memo(function CampHoverCard({
  data,
  point,
  time,
  includeChildren,
  gold,
  xp,
  preview = false,
}: {
  data: MapViewData;
  point: MapPoint;
  time: number;
  includeChildren: boolean;
  gold: string | null;
  xp: string | null;
  preview?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const economy = data.economy;
  const camp = economy?.camps.find((camp) => camp.pointId === point.id);
  const timing = camp ?? data.timings?.find((c) => c.pointId === point.id);
  const groups = useMemo(
    () =>
      economy && camp
        ? campGroups(economy, camp, time).map((group) => ({
            group,
            gold: goldText(groupGold(economy, group, time, includeChildren)),
            xp: groupExperience(economy, group, time, includeChildren),
          }))
        : [],
    [economy, camp, time, includeChildren],
  );
  const volume = (
    point.properties.volumename ||
    point.properties.triggerName ||
    timing?.name
  )?.replace(/^\[PR#\]/, "");
  const zones =
    data.zones?.filter(
      (zone) => zone.label.replace(/^\[PR#\]/, "") === volume,
    ) ?? [];
  const gaps = [];
  if (!groups.length) gaps.push(t("野怪组合"));
  if (gold === null) gaps.push(t("金币"));
  if (xp === null) gaps.push(t("经验"));
  if (!timing?.stack) gaps.push(t("叠野时间"));
  if (!timing) gaps.push(t("拉野时间"));
  if (!zones.length || zones.some((z) => z.zMin == null || z.zMax == null))
    gaps.push(t("刷新区域高度"));
  return (
    <section
      aria-label={t("营地组合详情")}
      className="mb-2 space-y-1.5 rounded border border-[#d7b46b]/30 bg-[#17232e] p-2 text-[11px] leading-5"
    >
      <h2 className="font-semibold">
        {mapPointLabel(point, locale)}
        {economy?.rosterBuild && (
          <span className="ml-2 font-normal text-[#e8c781]">
            {t("收益估算")}
          </span>
        )}
      </h2>
      <MapGaps data={data} point={point} fields={gaps} preview={preview} />
      <p className="text-[var(--text-muted)]">
        {t("{value0} · 单人清野，经验独享{value1}", {
          value0: clockText(time),
          value1: includeChildren ? t(" · 含分裂体") : "",
        })}
      </p>
      <p className="text-[#e8c781]">
        {t("金币 {value0}", { value0: gold ?? t("待补全") })}
      </p>
      <p className="text-[#a6daf4]">
        {t("经验 {value0}", { value0: xp ?? t("待补全") })}
      </p>
      <p>
        {timing?.stack
          ? t("叠野：每分钟 {value0}。整分钟前将野怪引出整个刷新体积。", {
              value0: timing.stack.map((n) => `:${n}`).join("–"),
            })
          : t("叠野时间待补全")}
      </p>
      {timing?.pulls.length ? (
        timing.pulls.map((pull) => (
          <p key={pull.team}>
            {t("{value0}拉野：{value1}", {
              value0: pull.team === "radiant" ? t("天辉") : t("夜魇"),
              value1: pull.windows
                .map((window) =>
                  window.map((n) => `:${String(n).padStart(2, "0")}`).join("–"),
                )
                .join(" / "),
            })}
          </p>
        ))
      ) : (
        <p className="text-[var(--text-muted)]">
          {timing
            ? t("该营地的游戏时间表未提供拉兵线时刻。")
            : t("拉野时间待补全")}
        </p>
      )}
      <p className="break-words font-mono text-[10px]">
        {t("生成点 X {value0} / Y {value1} / Z 轴 {value2}", {
          value0: point.x.toFixed(1),
          value1: point.y.toFixed(1),
          value2: point.z?.toFixed(1) ?? t("待补全"),
        })}
      </p>
      {!zones.length && <p>{t("刷新区域待补全")}</p>}
      {zones.map((zone) => (
        <p key={zone.id}>
          {zone.zMin == null && zone.zMax == null
            ? t("刷新区域 Z 轴范围待补全")
            : t("Z 轴范围：{value0}～{value1}", {
                value0: zone.zMin?.toFixed(1) ?? t("待补全"),
                value1: zone.zMax?.toFixed(1) ?? t("待补全"),
              })}
        </p>
      ))}
      {!groups.length && (
        <p className="border-t border-white/10 pt-1.5">{t("野怪组合待补全")}</p>
      )}
      {groups.map(({ group, gold, xp }) => (
        <div key={group.id} className="border-t border-white/10 pt-1.5">
          <p className="font-semibold">
            {campCompositionLabel(group, data, locale)}
          </p>
          <p>
            {t("{value0} 金 · {value1}", {
              value0: gold,
              value1: t("{value0} 经验", {
                value0: xp ? xpText(xp) : t("待补全"),
              }),
            })}
          </p>
          {[...group.members, ...(includeChildren ? group.children : [])].map(
            (member) => (
              <p key={member.unit} className="text-[var(--text-muted)]">
                {data.unitNames?.[member.unit]?.[gameLocale(locale)] || (
                  <span lang="zh-CN" data-source-text="">
                    {economy!.units[member.unit].name} ({t("中文")})
                  </span>
                )}
                {group.children.some((child) => child.unit === member.unit)
                  ? t("（分裂体）")
                  : ""}{" "}
                ×{member.count}
              </p>
            ),
          )}
        </div>
      ))}
    </section>
  );
});
