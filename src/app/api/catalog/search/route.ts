import { queryReplica } from "@/domain/catalog-replica";
import { peekCatalogReplica } from "@/server/services/catalog-replica";
import { getHeroCatalogSlice } from "@/server/repositories/heroes";
import { getAbilityCatalogSlice } from "@/server/repositories/abilities";
import { readUnitSnapshot } from "@/server/repositories/units";
import { readItemSnapshot } from "@/server/repositories/items";
import { readAttributeSnapshot } from "@/server/repositories/attributes";
import { parseHeroFilters } from "@/server/services/hero-filters";
import { parseAbilityFilters } from "@/server/services/ability-filters";
import { attributeSlice } from "@/server/services/attribute-catalog";
import {
  itemCatalogRows,
  unitCatalogRows,
} from "@/server/services/catalog-projections";
import { normalizeSearch } from "@/domain/search/query";
import { searchCatalogRows } from "@/domain/search/catalog";
import {
  searchKinds,
  type SearchHit,
  type SearchKind,
  type SearchResults,
} from "@/domain/search/results";
import { UNIT_CATEGORIES } from "@/domain/units";
import { createTranslator } from "@/i18n/messages";
import { isLocale } from "@/i18n/locale";
import { getWebDatabase } from "@/server/db/client";
import {
  getDeclaredPublicEnvironment,
  toPublicEnvironmentIdentity,
} from "@/server/environment/contract";
import { ListRequestError } from "@/server/services/catalog-cursor";
import {
  catalogJsonResponse,
  listProblemResponse,
  resolveListRouteRequest,
} from "../request";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url),
      args = url.searchParams;
    const q = (args.get("q") ?? "").trim(),
      release = args.get("release"),
      lang = args.get("lang") ?? "zh-CN",
      scope = args.get("kind");
    if (
      !release ||
      !q ||
      q.length > 100 ||
      !isLocale(lang) ||
      (scope !== null && !Object.hasOwn(searchKinds, scope)) ||
      [...args.keys()].some(
        (k) =>
          !["q", "release", "lang", "kind"].includes(k) ||
          args.getAll(k).length !== 1,
      )
    )
      throw new ListRequestError("Invalid search");
    args.delete("kind");
    const {
      params,
      sliceRequest,
      meta: selected,
    } = await resolveListRouteRequest(url);
    if (!selected) throw new ListRequestError("Missing release");
    const meta = selected;
    const dataset = meta.datasetVersionId;
    const pair = {
      datasetVersionId: dataset,
      assetDatasetVersionId: meta.assetDatasetVersionId,
    };
    const t = createTranslator(lang),
      en = lang === "en",
      limit = 5;
    const name = (r: { zhName: string; enName: string }) =>
      en ? r.enName : r.zhName;
    async function lookup(kind: SearchKind): Promise<SearchHit[]> {
      switch (kind) {
        case "heroes": {
          const filters = parseHeroFilters(params).filters;
          const replica = await peekCatalogReplica({
            ...pair,
            entity: kind,
            locale: filters.lang,
          });
          const rows = replica
            ? queryReplica(replica, filters).items.filter(
                (row) => "heroId" in row,
              )
            : (await getHeroCatalogSlice(filters, sliceRequest)).items;
          return rows.slice(0, limit).map((h) => ({
            kind,
            id: h.slug,
            name: name(h),
            detail: [
              en ? h.zhName : h.enName,
              t("基础移动速度") + " " + h.movementSpeed,
            ].join(" · "),
          }));
        }
        case "abilities": {
          const filters = parseAbilityFilters(params).filters;
          const replica = await peekCatalogReplica({
            ...pair,
            entity: kind,
            locale: filters.lang,
          });
          const rows = replica
            ? queryReplica(replica, filters).items.filter(
                (row) => "owners" in row,
              )
            : (await getAbilityCatalogSlice(filters, sliceRequest)).items;
          return rows.slice(0, limit).map((a) => ({
            kind,
            id: a.internalName,
            name: a.displayName,
            detail: [a.owners[0]?.displayName, a.description]
              .filter(Boolean)
              .join(" · ")
              .slice(0, 180),
          }));
        }
        case "items": {
          const snapshot = await readItemSnapshot(meta);
          if (!snapshot) throw new Error("Missing items");
          return searchCatalogRows(itemCatalogRows(snapshot.items), q, "item")
            .slice(0, limit)
            .map((i) => ({
              kind,
              id: i.internalName,
              name: name(i),
              detail: [
                i.cost ? i.cost + " G" : null,
                en ? i.descriptions.en : i.descriptions.zh,
              ]
                .filter(Boolean)
                .join(" · ")
                .slice(0, 180),
            }));
        }
        case "units": {
          const snapshot = await readUnitSnapshot(meta);
          if (!snapshot) throw new Error("Missing units");
          return searchCatalogRows(unitCatalogRows(snapshot.units), q, "unit")
            .slice(0, limit)
            .map((u) => ({
              kind,
              id: u.internalName,
              name: name(u),
              detail: [t(UNIT_CATEGORIES[u.category]), t(u.team), t(u.attack)]
                .filter(Boolean)
                .join(" · "),
            }));
        }
        case "attributes": {
          const snapshot = await readAttributeSnapshot(meta);
          if (!snapshot) throw new Error("Missing attributes");
          return attributeSlice(snapshot.summaries, dataset, {
            q,
            scope: "common",
          })
            .items.slice(0, limit)
            .map((a) => ({
              kind,
              id: a.id,
              name: en ? a.en : a.zh,
              detail: t(a.summary),
            }));
        }
      }
    }
    const kinds = scope
      ? [scope as SearchKind]
      : (Object.keys(searchKinds) as SearchKind[]);
    const results = await Promise.allSettled(kinds.map(lookup));
    // A full name in any catalog outranks incidental substrings elsewhere.
    const term = normalizeSearch(q);
    const hits = results.flatMap((r) =>
      r.status === "fulfilled" ? r.value : [],
    );
    const exact = (hit: SearchHit) =>
      normalizeSearch(hit.name) === term || normalizeSearch(hit.id) === term;
    hits.sort((a, b) => Number(exact(b)) - Number(exact(a)));
    const data: SearchResults = {
      release,
      assetDatasetVersionId: meta.assetDatasetVersionId,
      hits,
      missing: kinds.filter((_, i) => results[i].status === "rejected"),
    };
    const identity = toPublicEnvironmentIdentity(
      await (await getWebDatabase()).verifyIdentity(),
    );
    return catalogJsonResponse(data, identity);
  } catch (error) {
    return listProblemResponse(error, getDeclaredPublicEnvironment());
  }
}
