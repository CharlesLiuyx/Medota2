import { MissingReleaseCoverage } from "@/components/release-navigation";
import { DataUnavailable } from "@/components/data-unavailable";
import { gameLocale } from "@/i18n/config";
import { getRequestLocale, getTranslations } from "@/i18n/server";
import { HEROES_PATH } from "@/importers/dota-vpk/hero-source";
import type { MapInput } from "@/domain/research/studies";
import { isEnvironmentConnectionError } from "@/server/environment/policy";
import { readMapPackage } from "@/server/map/collection";
import {
  getCatalogMeta,
  getHeroRankingRows,
} from "@/server/repositories/heroes";
import { resolvePageRelease } from "@/server/services/releases";
import type { SearchParams } from "@/server/services/hero-filters";
import { Research } from "./research";

export async function generateMetadata() {
  return { title: (await getTranslations())("对局研究") };
}

async function landmarks(id: string, client: string): Promise<MapInput | null> {
  const pkg = await readMapPackage(id);
  if (!pkg || pkg.map.provenance.client_version !== client) return null;
  const points: MapInput["points"] = [];
  for (const { id, kind, x, y, team } of pkg.map.points) {
    if (
      kind === "tower" ||
      kind === "fountain" ||
      kind === "gate" ||
      kind === "rune"
    ) {
      if (!points.some((p) => (p.x === x && p.y === y) || p.id === id))
        points.push({ id, kind, x, y, team });
    }
  }
  return points.length > 1
    ? { id, client, revision: pkg.revision, points }
    : null;
}

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  try {
    return await renderResearch(await searchParams);
  } catch (error) {
    if (!isEnvironmentConnectionError(error)) throw error;
    return <DataUnavailable />;
  }
}

async function renderResearch(params: SearchParams) {
  const t = await getTranslations();
  const release = await resolvePageRelease("/research", params);
  if (!release?.catalogId) return <MissingReleaseCoverage kind={t("英雄")} />;
  const meta = await getCatalogMeta(release.catalogId);
  if (!meta) return <DataUnavailable />;
  const [heroes, map] = await Promise.all([
    getHeroRankingRows(
      meta.datasetVersionId,
      gameLocale(await getRequestLocale()),
    ),
    release.mapId
      ? landmarks(release.mapId, meta.clientVersion).catch((error) => {
          console.warn("[research] map unavailable", error);
          return null;
        })
      : null,
  ]);
  if (!heroes.length) return <DataUnavailable />;
  const requested = params.hero ?? heroes[0].internal_name;
  if (!heroes.some((h) => h.internal_name === requested))
    return <MissingReleaseCoverage kind={t("英雄")} />;
  return (
    <Research
      initialHero={String(requested)}
      key={release.id + ":" + requested}
      heroes={heroes}
      map={map}
      catalog={{
        release: release.id,
        patch: release.patch,
        catalog: meta.datasetVersionId,
        client_version: meta.clientVersion,
        source_repository: meta.sourceRepository,
        source_commit: meta.sourceCommit,
        source_path: HEROES_PATH,
        imported_at: meta.importedAt.toISOString(),
        importer_version: meta.importerVersion,
        schema_version: meta.schemaVersion,
      }}
    />
  );
}
