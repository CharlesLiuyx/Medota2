import "server-only";
import { sha256 } from "@/lib/hash";
import { PRIMARY_ATTRIBUTES } from "@/domain/heroes";
import { adaptInventory } from "@/importers/dota-vpk/inventory-adapter";
import type { getItemOverview } from "@/server/repositories/items";
import { rememberPickerKeys } from "@/server/repositories/item-icon-groups";
import { itemCatalogRows } from "./catalog-projections";

type Projection = { catalogJson: string; revision: string; supported: boolean };
type Overview = Awaited<ReturnType<typeof getItemOverview>>;
// Immutable projections live only as long as their verified source snapshot.
type Projections = WeakMap<object, Map<string, Projection>>;
const runtime = globalThis as typeof globalThis & {
  medota2InventoryProjections?: Projections;
};
const projections: Projections =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2InventoryProjections ??= new WeakMap())
    : new WeakMap();
export function getHeroInventoryCatalog(
  { meta, snapshot, imageVersion }: Overview,
  primary: string,
) {
  if (!meta || !snapshot) return null;
  const cached = projections.get(snapshot) ?? new Map<string, Projection>();
  let projection = cached.get(primary);
  if (!projection) {
    const catalog = adaptInventory(
      snapshot,
      {
        repository: meta.sourceRepository,
        commit: meta.sourceCommit,
        path: "scripts/npc/items.txt",
        clientVersion: meta.clientVersion,
      },
      primary,
    );
    if (catalog.supported && imageVersion)
      rememberPickerKeys(imageVersion, catalog.items);
    const search = new Map(
      itemCatalogRows(snapshot.items).map((item) => [
        item.internalName,
        item.searchText,
      ]),
    );
    for (const item of [
      ...catalog.items,
      ...catalog.neutralTiers.flatMap((t) => [...t.items, ...t.enchantments]),
    ])
      item.searchText = search.get(item.internalName) ?? item.searchText;
    // The page and the API can build the same file snapshot in different
    // processes. Preserve each import time in the audit data, but do not let
    // that local clock change the identity of identical equipment.
    const content = {
      ...catalog,
      provenance: { ...catalog.provenance, imported_at: undefined },
    };
    projection = {
      catalogJson: JSON.stringify(catalog),
      revision: sha256(JSON.stringify(content)),
      supported: catalog.supported,
    };
    cached.set(primary, projection);
    projections.set(snapshot, cached);
  }
  return projection;
}

export function heroInventorySource(
  items: Overview,
  primary: string,
  destination: string | null,
) {
  const { meta, imageVersion } = items;
  const prepared =
    items.snapshot && projections.get(items.snapshot)?.has(primary);
  const projection = getHeroInventoryCatalog(items, primary);
  if (!projection || !meta) return { catalogJson: null, imageVersion };
  // Keep document visits (and clients without Fetch Metadata) self-contained.
  // Fetch Metadata only selects a transport. Both paths require the same
  // visible dataset, verified source and primary-specific catalog.
  if (
    !projection.supported ||
    !PRIMARY_ATTRIBUTES.some((key) => key === primary)
  )
    return { catalogJson: projection.catalogJson, imageVersion };

  const query = new URLSearchParams({
    dataset: meta.datasetVersionId,
    primary,
    v: projection.revision,
  });
  return {
    url: `/api/catalog/hero-inventory?${query}`,
    // The first adaptation can take longer than a normal navigation. Send
    // its result on this stream and avoid a second round trip on a cold start.
    catalogJson:
      destination === "empty" && prepared ? null : projection.catalogJson,
    imageVersion,
  };
}
