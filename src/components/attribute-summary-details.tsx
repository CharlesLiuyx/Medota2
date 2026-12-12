"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "@/i18n/provider";
import type { EntityPreview } from "@/presentation/entity-preview";
import { attributeDefinition } from "@/domain/attributes";
import { attributeFormulaText } from "@/presentation/attribute-formula-text";
interface Details {
  release: string;
  id: string;
  datasetVersionId: string;
  sourceCommit: string;
  summary: string;
  scope: string;
  unit: string;
  formula: {
    expression: string;
    basis: string;
    note: string;
    url?: string;
  } | null;
  effects: Array<{ label: string; unit: string; expression: string }>;
}
export function AttributeSummaryDetails({ entity }: { entity: EntityPreview }) {
  const params = useSearchParams();
  const release =
    new URL(entity.href ?? "", "http://localhost").searchParams.get(
      "release",
    ) ?? params.get("release");
  const t = useTranslations();
  const [attempt, setAttempt] = useState(0);
  const key = `${release}:${entity.key}:${entity.attributeValue ?? ""}`;
  const [result, setResult] = useState<{
    key: string;
    data?: Details;
    error?: boolean;
  }>();
  useEffect(() => {
    if (!release) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ release, id: entity.key });
    if (entity.attributeValue) query.set("value", entity.attributeValue);
    void fetch(`/api/attributes/preview?${query}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json()) as Details;
        if (
          !response.ok ||
          data.release !== release ||
          data.id !== entity.key ||
          (release.startsWith("c:") &&
            data.datasetVersionId !== release.slice(2))
        )
          throw new Error("Invalid attribute preview");
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, error: true });
      });
    return () => controller.abort();
  }, [release, entity.key, entity.attributeValue, key, attempt]);
  const current = result?.key === key ? result : undefined;
  const description = entity.description && (
    <p className="mt-1 text-[var(--text-secondary)]">{entity.description}</p>
  );
  if (!release || current?.error)
    return (
      <>
        {description}
        <p className="mt-1 text-[var(--text-muted)]" role="status">
          {t("属性计算说明暂不可用。")}
          {release && (
            <button
              className="ml-2 underline"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t("重试")}
            </button>
          )}
        </p>
      </>
    );
  if (!current?.data)
    return (
      <>
        {description}
        <p className="mt-1 text-[var(--text-muted)]" role="status">
          {t("正在加载计算说明…")}
        </p>
      </>
    );
  const data = current.data;
  const growth = /gain|growth/iu.test(entity.attributeField ?? "");
  const formula =
    data.formula &&
    attributeFormulaText(t, data.id, data.sourceCommit, entity.attributeValue);
  const numeric = attributeDefinition(data.id)?.valueType === "number";
  return (
    <div className="mt-1.5 space-y-1" data-attribute-calculation>
      {data.effects.length ? (
        <div className="tabular-nums">
          <div className="mb-1 text-[var(--text-secondary)]">
            {t(growth ? "每级成长的基础贡献" : "当前数值的基础贡献")}
          </div>
          <dl>
            {data.effects.map((effect) => (
              <div
                key={effect.label}
                className="flex flex-wrap justify-between gap-x-3"
              >
                <dt>{t(effect.label)}</dt>
                <dd>
                  {effect.expression} {t(effect.unit)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="tabular-nums">
          {formula || entity.description || t(data.summary)}
        </p>
      )}
      {data.scope && !data.id.includes("~") && (
        <p className="text-[var(--text-secondary)]">{t(data.scope)}</p>
      )}
      {data.formula ? (
        <p className="text-[11px] text-[#c4a16a]">{t(data.formula.basis)}</p>
      ) : (
        numeric && (
          <p className="text-[11px] text-[var(--text-muted)]">
            {t("当前版本暂无已核对的计算公式。")}
          </p>
        )
      )}
    </div>
  );
}
