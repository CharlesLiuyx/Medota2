import {
  attributeSlice,
  initialAttributeDefinitions,
  type AttributeQuery,
  parseAttributeQuery,
} from "@/server/services/attribute-catalog";
import { getTranslations } from "@/i18n/server";
import { headers } from "next/headers";
import { resolvePageRelease } from "@/server/services/releases";
import { MissingReleaseCoverage } from "@/components/release-navigation";
import { loadAttributeSnapshot } from "./load-snapshot";
import {
  getCatalogMeta,
  type ActiveDatasetMeta,
} from "@/server/repositories/heroes";
import { AttributeCatalog } from "@/components/attribute-catalog";
import { PageInfoTooltip } from "@/components/ui/page-info-tooltip";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("属性图鉴") };
}
export default async function AttributesPage({
  searchParams,
}: {
  searchParams: Promise<import("@/server/services/hero-filters").SearchParams>;
}) {
  const t = await getTranslations();
  const query = await searchParams;
  const selected = await resolvePageRelease("/attributes", query);
  if (selected && !selected.catalogId)
    return <MissingReleaseCoverage kind={t("属性")} />;
  const meta = await getCatalogMeta(selected?.catalogId ?? undefined);
  if (!meta) return <MissingReleaseCoverage kind={t("属性")} />;
  const filters = parseAttributeQuery(
    new URLSearchParams(
      Object.entries(query).flatMap(([k, v]) =>
        v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((s) => [k, s]),
      ),
    ),
  );
  // The default page already knows the actual first definitions. Let the
  // browser cancel an unstarted index build if the user immediately leaves.
  const deferReferences =
    !filters.q &&
    filters.scope === "common" &&
    !filters.namesOnly &&
    (await headers()).get("sec-fetch-dest") === "empty";
  return (
    <main className="mx-auto min-h-[70vh] max-w-[var(--content-max)] px-4 py-4 sm:px-6">
      <AttributeCatalog
        key={meta.datasetVersionId}
        header={
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold">{t("属性图鉴")}</h1>
            <PageInfoTooltip label={t("属性图鉴")}>
              <p>
                {t(
                  "从英雄、技能、单位和物品的数值进入机制。通用属性共用身份，专属参数保留所属对象；解释与关联跟随所选版本。",
                )}
              </p>
            </PageInfoTooltip>
          </div>
        }
        initialSlice={initialAttributeDefinitions(
          meta.sourceCommit,
          meta.datasetVersionId,
          filters,
        )}
        deferReferences={deferReferences}
        request={deferReferences ? undefined : loadReferences(meta, filters)}
        version={meta.datasetVersionId}
      />
    </main>
  );
}

async function loadReferences(
  meta: ActiveDatasetMeta,
  filters: AttributeQuery,
) {
  const snapshot = await loadAttributeSnapshot(meta);
  return {
    missing: snapshot.missing,
    totalAttributes: snapshot.summaries.length,
    slice: attributeSlice(snapshot.summaries, meta.datasetVersionId, filters),
  };
}
