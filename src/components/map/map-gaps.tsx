"use client";
import type { MapPoint, MapViewData } from "@/domain/map/schema";
import { useLocale, useTranslations } from "@/i18n/provider";
import { mapPointLabel } from "@/presentation/map-labels";

const author = "charlesliu@one2x.ai";

export function MapGaps({
  data,
  point,
  fields = [],
  preview = false,
}: {
  data: MapViewData;
  point: MapPoint;
  fields?: string[];
  preview?: boolean;
}) {
  const t = useTranslations(),
    locale = useLocale();
  const missing = [...fields];
  if (point.z === null)
    missing.push(point.kind === "camp" ? t("生成点高度") : t("高度"));
  if (
    point.team === "unknown" &&
    ["tower", "barracks", "ancient", "fountain", "watcher"].includes(point.kind)
  )
    missing.push(t("阵营"));
  if (data.mapIcons?.missing.includes(point.id)) missing.push(t("小地图图标"));
  if (point.kind === "watcher" && !data.watcherRules)
    missing.push(t("监视者规则"));
  if (!missing.length) return null;
  const version = data.mapVersion ?? data.clientVersion ?? "";
  const subject = t("申请补全地图资料 · {version} · {name}", {
    version,
    name: mapPointLabel(point, locale),
  });
  const gaps = missing.join(" / ");
  const body = [
    subject,
    point.properties.volumename || point.id,
    `X ${point.x} / Y ${point.y}`,
    t("待补全项目 · {fields}", { fields: gaps }),
    data.visionResource?.datasetRevision,
  ]
    .filter(Boolean)
    .join("\r\n");
  return (
    <div className="my-2 rounded border-l-2 border-[#e8c781] bg-[#e8c781]/[.06] px-2 py-1.5 text-[11px] leading-4">
      <p className="text-[#e8c781]">{t("部分资料仍在整理中")}</p>
      <p className="my-0.5 text-[var(--text-secondary)]">
        {missing.map((field, i) => (
          <span className="inline-block" key={field}>
            {i > 0 ? " / " : ""}
            {field}
          </span>
        ))}
      </p>
      {preview ? (
        <p>{t("点击营地，向作者申请补全资料")}</p>
      ) : (
        <a
          className="inline-block text-[#a6daf4] underline underline-offset-2"
          href={`mailto:${author}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
        >
          {t("向作者申请补全资料")}
          <span className="block">{author}</span>
        </a>
      )}
    </div>
  );
}
