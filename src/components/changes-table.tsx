"use client";
import { DeferredResource } from "./deferred-resource";
import {
  Info,
  ArrowDown,
  ArrowUp,
  Minus,
  FileText,
  CircleHelp,
} from "lucide-react";
import { useMemo, useSyncExternalStore, useState } from "react";
import { useLocale, useTranslations } from "@/i18n/provider";
import type { EntityPreview } from "@/presentation/entity-preview";
import {
  EntityReference,
  EntityText,
  EntityReferenceWidthSample,
} from "./entity-reference";
import { HoverTooltip } from "./ui/hover-tooltip";
import { GroupedTable, type GroupedTableColumn } from "./ui/grouped-table";
import {
  CHANGE_TABLE_KINDS,
  impactCategory,
  impactLabels,
  changeSubjectKey,
  type ChangeTableGroup,
  type ChangeTableRow,
  type ChangeTableKind,
} from "@/presentation/changes-table";
import styles from "./changes-table.module.css";
const categories = Object.keys(impactLabels) as (keyof typeof impactLabels)[];
const directionIcons = {
  nerf: ArrowDown,
  buff: ArrowUp,
  neutral: Minus,
  mixed: Minus,
  pending: CircleHelp,
  text: FileText,
};
const kindLabels = {
  mechanism: "机制",
  hero: "英雄",
  item: "物品",
  other: "其他",
};
function Impact({ row }: { row: ChangeTableRow }) {
  const t = useTranslations();
  const locale = useLocale();
  const impact = row.impact;
  const name = impactLabels[impactCategory(row)];
  const Icon = directionIcons[impactCategory(row)];
  const percent =
    impact.percent === null
      ? "—"
      : `${impact.percent > 0 ? "+" : ""}${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(impact.percent)}%`;
  const deltas = impact.delta?.values;
  const distinct = deltas?.every((value) => value === deltas[0])
    ? deltas.slice(0, 1)
    : deltas;
  const deltaText = distinct
    ? distinct
        .map((value) =>
          new Intl.NumberFormat(locale, {
            signDisplay: "exceptZero",
            maximumSignificantDigits: 12,
            useGrouping: false,
          }).format(value),
        )
        .join(" / ") +
      (impact.delta?.unit === "percentagePoints"
        ? ` ${t("百分点")}`
        : impact.delta?.unit === "seconds"
          ? t(" 秒")
          : "")
    : "—";
  return (
    <HoverTooltip
      className={`${styles.impact} ${styles[impact.direction]}`}

      content={
        <div className="space-y-2">
          <strong>
            {t(name)}
            {impact.mixed && t("各等级有增有减")}
          </strong>
          <p>{t(impact.rule)}</p>
          <p>
            {t("实际差值")}：{deltaText}
          </p>
          <p>
            {t(
              "差值为终点减起点，多等级逐级计算；相同差值合并显示，百分比属性使用百分点。",
            )}
          </p>
          {impact.basis && (
            <p>
              {t("按条件生效后的数值比较")}：{impact.basis.before} →{" "}
              {impact.basis.after}
            </p>
          )}
          <p>
            {t(
              "幅度为各等级数值变化率的均值，以旧值绝对值为分母；旧值为零时不计算百分比。",
            )}
          </p>
          <p>
            {t(
              "排序结合控制、冷却、经济等作用、变化尺度及天赋条件；估算优先级不代表胜率或整体强度变化。",
            )}
          </p>
          <p className="text-[var(--text-muted)]">
            {t("影响优先级")} · {impact.score.toFixed(1)}
          </p>
        </div>
      }
    >
      <span className={styles.direction}>
        <Icon aria-hidden="true" className="size-3" />
        {t(name)}
        {impact.mixed ? " ±" : ""}
      </span>
      <span className={styles.percent}>
        {impact.mixed && t("均值")} {percent}
      </span>
      <span
        className={styles.delta}
        data-change-delta=""
        aria-label={`${t("实际差值")}：${deltaText}`}
      >
        Δ {deltaText}
      </span>
    </HoverTooltip>
  );
}
function Sources({
  row,
  sourceUrl,
}: {
  row: ChangeTableRow;
  sourceUrl?: string;
}) {
  const t = useTranslations();
  return (
    <HoverTooltip
      className={styles.source}

      content={
        <div className="space-y-3">
          <strong>{t("变化依据")}</strong>
          {row.notes.length > 0 && (
            <div>
              <p className="mb-1 text-[var(--text-muted)]">
                {t("官方更新说明")}
              </p>
              {row.notes.map((note, i) => (
                <p key={i}>
                  {note.text}
                  {note.detail ? ` · ${note.detail}` : ""}
                </p>
              ))}
              {sourceUrl && (
                <a
                  className="mt-2 inline-block underline"
                  href={
                    row.notes.find((note) => note.sourceUrl)?.sourceUrl ??
                    sourceUrl
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("官方更新说明")} ↗
                </a>
              )}
            </div>
          )}
          {!(row.evidenceRef?.count ?? row.evidence.length) && (
            <p>{t("此项未展示对应数值差异，需进一步核对；保留官方说明。")}</p>
          )}
          {row.evidenceRef ? (
            <DeferredResource<ChangeTableRow["evidence"]>
              url={row.evidenceRef.url}
            >
              {(evidence) => <Evidence evidence={evidence} />}
            </DeferredResource>
          ) : (
            <Evidence evidence={row.evidence} />
          )}
        </div>
      }
    >
      <FileText aria-hidden="true" className="size-3.5" />
      <span
        className="sr-only"
        lang={row.sourceLocale}
        data-source-text={row.sourceLocale ? "" : undefined}
      >
        {t("变化依据")} · {row.entity.name} · {row.label}
      </span>
    </HoverTooltip>
  );
}
function entityCellKey(entity: EntityPreview) {
  return `entity:${JSON.stringify(entity)}`;
}
function Table({
  compact,
  groups,
  kind,
  identity,
  before,
  after,
  sourceUrl,
  references,
}: {
  compact: boolean;
  references: EntityPreview[];
  groups: ChangeTableGroup[];
  kind: ChangeTableKind;
  identity: string;
  before: string;
  after: string;
  sourceUrl?: string;
}) {
  const t = useTranslations();
  const count = groups.reduce((n, group) => n + group.rows.length, 0);
  const counts = Object.fromEntries(
    categories.map((direction) => [
      direction,
      groups.reduce(
        (total, group) =>
          total +
          group.rows.filter((row) => impactCategory(row) === direction).length,
        0,
      ),
    ]),
  );
  const widthSamples = (entities: EntityPreview[]) =>
    [...new Set(entities.map((entity) => entity.kind))].map((kind) => {
      const matches = entities.filter((entity) => entity.kind === kind);
      return (
        <div key={kind}>
          <EntityReferenceWidthSample
            entity={matches[0]}
            names={matches.map((entity) => entity.name)}
          />
        </div>
      );
    });
  const columns: GroupedTableColumn<ChangeTableGroup, ChangeTableRow>[] = [
    {
      key: "number",
      header: "#",
      width: 40,
      className: styles.number,
      render: (_row, group, index) => group.start + index,
    },
    {
      key: "owner",
      header: t(kind === "hero" ? "英雄" : "对象"),
      widthSample: widthSamples(groups.map((group) => group.entity)),
      fitContent: true,
      maxContentWidth: 200,
      merged: true,
      mergeKey: (_row, group) => entityCellKey(group.entity),
      render: (_row, group) => <EntityReference entity={group.entity} inline />,
    },
    {
      key: "subject",
      header: t("改动项"),
      mergeKey: (row) => entityCellKey(row.entity),
      widthSample: widthSamples(
        groups.flatMap((group) => group.rows.map((row) => row.entity)),
      ),
      fitContent: true,
      maxContentWidth: 200,
      render: (row) => <EntityReference entity={row.entity} inline />,
    },
    {
      key: "detail",
      header: t("详情"),
      className: styles.detail,
      mergeKey: (row) =>
        row.property
          ? `${row.impact.direction}:${entityCellKey(row.property)}`
          : `text:${row.impact.direction}:${row.sourceLocale ?? ""}:${row.label}`,
      render: (row) =>
        row.property ? (
          <EntityReference entity={row.property} icon={false} inline />
        ) : (
          <span
            lang={row.sourceLocale}
            data-source-text={row.sourceLocale ? "" : undefined}
          >
            <EntityText text={row.label} entities={references} />
          </span>
        ),
    },
    {
      key: "before",
      header: before,
      mergeKey: (row) =>
        `text:${row.impact.direction}:${row.sourceLocale ?? ""}:${row.before ?? "—"}`,
      width: "clamp(200px, 16vw, 280px)",
      fitContent: true,
      maxContentWidth: 260,
      className: styles.before,
      cellProps: (row) => ({
        "data-change-before": "",
        lang: row.sourceLocale,
        "data-source-text": row.sourceLocale ? "" : undefined,
      }),
      render: (row) => (
        <EntityText text={row.before ?? "—"} entities={references} />
      ),
    },
    {
      key: "after",
      header: after,
      mergeKey: (row) =>
        `text:${row.impact.direction}:${row.sourceLocale ?? ""}:${row.after ?? "—"}`,
      width: "clamp(200px, 16vw, 280px)",
      fitContent: true,
      maxContentWidth: 260,
      className: styles.after,
      cellProps: (row) => ({
        "data-change-after": "",
        lang: row.sourceLocale,
        "data-source-text": row.sourceLocale ? "" : undefined,
      }),
      render: (row) => (
        <EntityText text={row.after ?? "—"} entities={references} />
      ),
    },
    {
      key: "impact",
      header: t("方向 / 幅度 / 差值"),
      width: "clamp(230px, 21vw, 320px)",
      mergeKey: (row) => `impact:${JSON.stringify(row.impact)}`,
      render: (row) => <Impact row={row} />,
    },
    {
      key: "source",
      mergeKey: (row) =>
        `source:${JSON.stringify([row.entity.name, row.label, row.sourceLocale, row.evidence, row.notes, sourceUrl])}`,
      header: (
        <>
          <Info aria-hidden="true" className="size-3" />
          <span className="sr-only">{t("来源")}</span>
        </>
      ),
      width: 32,
      render: (row) => <Sources row={row} sourceUrl={sourceUrl} />,
    },
  ];
  return (
    <section className={styles.section} aria-label={t(kindLabels[kind])}>
      <h2 className={styles.heading}>
        {t(kindLabels[kind])}
        <span>{count}</span>
        {!!count && (
          <span className={styles.legend}>
            {categories
              .filter(
                (direction) => counts[direction] || direction === "neutral",
              )
              .map((direction) => {
                const Icon = directionIcons[direction];
                return (
                  <span key={direction} data-direction-count={direction}>
                    <Icon aria-hidden="true" />
                    {t(impactLabels[direction])} {counts[direction]}
                  </span>
                );
              })}
          </span>
        )}
      </h2>
      <GroupedTable
        groups={groups}
        columns={
          compact
            ? [
                {
                  key: "summary",
                  header: (
                    <>
                      {before} → {after}
                    </>
                  ),
                  render: (row, group) => (
                    <div className="grid min-w-0 gap-1 whitespace-normal break-words py-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1">
                        <EntityReference entity={group.entity} inline />
                        {row.entity.key !== group.entity.key && (
                          <EntityReference entity={row.entity} inline />
                        )}
                        <span className="ml-auto">
                          <Sources row={row} sourceUrl={sourceUrl} />
                        </span>
                      </div>
                      <div
                        lang={row.sourceLocale}
                        data-source-text={row.sourceLocale ? "" : undefined}
                      >
                        {row.label} ·{" "}
                        <span className={styles.before} data-change-before="">
                          {row.before ?? "—"}
                        </span>{" "}
                        →{" "}
                        <strong data-change-after="">{row.after ?? "—"}</strong>
                      </div>
                      <Impact row={row} />
                    </div>
                  ),
                },
              ]
            : columns
        }
        identity={`${identity}:${kind}`}
        label={t(kindLabels[kind])}
        minWidth={compact ? 0 : 1200}
        rowKey={(row) => row.key}
        groupProps={(group) => ({ "data-change-group": group.key })}
        rowProps={(row, group, index) => ({
          className: styles.directionRow,
          "data-direction-start":
            index === 0 ||
            changeSubjectKey(group.rows[index - 1]) !== changeSubjectKey(row) ||
            group.rows[index - 1].impact.direction !== row.impact.direction
              ? ""
              : undefined,
          "data-change-row": "",
          "data-change-subject": changeSubjectKey(row),
          "data-impact-score": row.impact.score,
          "data-direction": row.impact.direction,
        })}
        empty={<p className={styles.empty}>{t("没有可确认的变化")}</p>}
      />
    </section>
  );
}

const onHydrate = () => () => {};
export function ChangesTable({
  groups,
  ...props
}: {
  groups: ChangeTableGroup[];
  identity: string;
  before: string;
  after: string;
  sourceUrl?: string;
  references: EntityPreview[];
}) {
  const t = useTranslations();
  const hydrated = useSyncExternalStore(
    onHydrate,
    () => true,
    () => false,
  );
  const [choice, setCompact] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(max-width: 639px)").matches,
  );
  const compact = hydrated && choice;
  const sections = useMemo(
    () =>
      CHANGE_TABLE_KINDS.map((kind) => ({
        kind,
        groups: groups.filter((group) => group.kind === kind),
      })),
    [groups],
  );
  return (
    <div className={styles.tables}>
      <button
        type="button"
        className="mb-2 text-xs text-[#e4c584]"
        onClick={() => setCompact(!compact)}
      >
        {t(compact ? "展开完整表格" : "切换到紧凑对照")}
      </button>
      {sections.map((section) => (
        <Table
          key={`${props.identity}:${compact}:${section.kind}`}
          compact={compact}
          {...props}
          {...section}
        />
      ))}
    </div>
  );
}

function Evidence({ evidence }: { evidence: ChangeTableRow["evidence"] }) {
  const t = useTranslations();
  return (
    <>
      {" "}
      {evidence.map((e, i) => (
        <div key={i} className="break-words text-[11px]">
          <p>{e.path}</p>
          {[
            [t("起始版本"), e.beforeSources],
            [t("所选版本"), e.afterSources],
          ].map(([name, sources]) => (
            <div key={String(name)}>
              <strong>{String(name)}</strong>
              {(sources as typeof e.beforeSources).map((s, j) => (
                <p key={j} className="text-[var(--text-muted)]">
                  {s.repository} · {s.path}
                  {s.line ? `:${s.line}` : ""}
                  <br />
                  {s.commit ?? s.sha256 ?? "—"}
                </p>
              ))}
            </div>
          ))}
          <details>
            <summary>{t("查看原始字段与来源")}</summary>
            <pre className="whitespace-pre-wrap break-all">
              {JSON.stringify(e, null, 2)}
            </pre>
          </details>
        </div>
      ))}
    </>
  );
}
