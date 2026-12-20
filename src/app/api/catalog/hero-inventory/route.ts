import { PRIMARY_ATTRIBUTES } from "@/domain/heroes";
import { getWebDatabase } from "@/server/db/client";
import { toPublicEnvironmentIdentity } from "@/server/environment/contract";
import { getItemOverview } from "@/server/repositories/items";
import { isListDatasetVersionId } from "@/server/services/catalog-cursor";
import { getHeroInventoryCatalog } from "@/server/services/hero-inventory";
import { catalogJsonResponse } from "../request";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dataset = params.get("dataset");
  const primary = PRIMARY_ATTRIBUTES.find(
    (key) => key === params.get("primary"),
  );
  const revision = params.get("v");
  if (
    params.size !== 3 ||
    !dataset ||
    !isListDatasetVersionId(dataset) ||
    !primary ||
    !revision ||
    !/^[a-f0-9]{64}$/u.test(revision)
  )
    return Response.json(
      { error: "Invalid inventory request" },
      { status: 400 },
    );

  const db = await getWebDatabase();
  const identity = toPublicEnvironmentIdentity(await db.verifyIdentity());
  const items = await getItemOverview(dataset, false);
  if (!items.meta || items.meta.datasetVersionId !== dataset)
    return catalogJsonResponse({ error: "Catalog unavailable" }, identity, 404);
  const projection = getHeroInventoryCatalog(items, primary);
  if (!projection)
    return catalogJsonResponse(
      { error: "Inventory unavailable" },
      identity,
      503,
    );
  if (!projection.supported || projection.revision !== revision)
    return catalogJsonResponse({ error: "Inventory changed" }, identity, 409);
  return catalogJsonResponse(
    {
      dataset,
      primary,
      revision,
      catalog: JSON.parse(projection.catalogJson),
    },
    identity,
  );
}
