import type { ItemDefinition } from "@/domain/items";
import type { PreparedEntityAsset } from "@/domain/assets";
import { canonicalJsonSha256, sha256 } from "@/lib/hash";
import { readSupplementalItemIcon } from "./item-supplements";
import { realpath } from "node:fs/promises";
import {
  ITEM_TEXTURE_FILTER,
  readValveAssetExtractionManifest,
} from "./extraction-manifest";
import { buildVariants, readExtractedSource } from "./catalog-assets";
import {
  readSteamStaticSource,
  STEAM_STATIC_SOURCE,
} from "./steam-static-assets";

export const ITEM_ASSET_PROVIDER = "item-icons-v1";
export interface PreparedItemBinding {
  key: string;
  resolution: "icon" | "shared_icon";
  asset: PreparedEntityAsset;
  provenance: Record<string, unknown>;
}
/** Valve's item image convention; recipe definitions use the native recipe icon. */
export function itemImagePath(item: ItemDefinition): string {
  if (!/^item_[a-z0-9_]+$/u.test(item.internalName))
    throw new Error("Invalid item image key.");
  const key =
    item.category === "recipe" ? "recipe" : item.internalName.slice(5);
  return `/apps/dota2/images/dota_react/items/${key}.png`;
}
export async function prepareItemAssets(
  items: ItemDefinition[],
  catalogCommit?: string,
  allowPartial = false,
  local?: { root: string; clientVersion: string; sourceRevision: string },
  offline = false,
) {
  if (
    !items.length ||
    new Set(items.map((item) => item.internalName)).size !== items.length
  )
    throw new Error("Item asset source keys must be nonempty and unique.");
  const root = local && (await realpath(local.root));
  const extraction =
    root && local ? await readValveAssetExtractionManifest(root) : null;
  const useLocal =
    extraction &&
    extraction.source2Viewer.filters.includes(ITEM_TEXTURE_FILTER) &&
    extraction.clientVersion === local?.clientVersion;
  if (
    useLocal &&
    (!extraction.steamSha256 ||
      extraction.sourceRevision !== local?.sourceRevision)
  )
    throw new Error("Native item extraction build mismatch.");
  const cache = new Map<string, ReturnType<typeof readSteamStaticSource>>();
  const read = (path: string) => {
    let pending = cache.get(path);
    if (!pending) {
      pending = readSteamStaticSource(path);
      cache.set(path, pending);
    }
    return pending;
  };
  const bindings: PreparedItemBinding[] = [];
  const missing: string[] = [];
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const item = items[next++];
      const path = itemImagePath(item);
      const texture =
        ITEM_TEXTURE_FILTER +
        (item.category === "recipe" ? "recipe" : item.internalName.slice(5)) +
        "_png.vtex_c";
      const native =
        root && useLocal ? await readExtractedSource(root, texture) : null;
      const steam = native || offline ? null : await read(path);
      const supplemental =
        offline || native || steam || item.category === "recipe"
          ? null
          : await readSupplementalItemIcon(item.internalName, catalogCommit);
      const source = native ?? steam ?? supplemental;
      if (!source) {
        missing.push(item.internalName);
        continue;
      }
      const hash = sha256(source.bytes);
      const variants = await buildVariants(source);
      const shared = item.category === "recipe";
      const provenance = {
        source_repository:
          native?.sourceRepository ??
          supplemental?.repository ??
          STEAM_STATIC_SOURCE,
        source_commit: supplemental?.commit ?? null,
        source_path: source.logicalPath,
        source_url: source.sourceUrl,
        source_sha256: hash,
        imported_at: new Date().toISOString(),
        client_version: native ? extraction!.clientVersion : null,
        ...(native
          ? {
              source_revision: extraction!.sourceRevision,
              steam_sha256: extraction!.steamSha256,
              native_vpk_sha256: extraction!.vpk.sha256,
              extracted_at: extraction!.extractedAt,
              decoder: extraction!.source2Viewer.version,
            }
          : {}),
        version_note: native
          ? "Extracted from the matching installed game build."
          : "Artwork is not verified against the catalog client build.",
        mapping: shared ? "native_recipe_icon" : "item_internal_name",
        importer_version: native
          ? "item-native-vpk/1"
          : supplemental
            ? "item-vpk-mirror/1"
            : ITEM_ASSET_PROVIDER,
        schema_version: "item-assets-v1",
      };
      bindings.push({
        key: item.internalName,
        resolution: shared ? "shared_icon" : "icon",
        provenance,
        asset: {
          entityType: "item",
          entityKey: item.internalName,
          assetKind: "icon",
          requestedLogicalPath: `items/${item.internalName}`,
          resolvedLogicalPath: source.logicalPath,
          resolutionKind: shared ? "alias" : "exact",
          sourceStatus: "available",
          sourceRepository: provenance.source_repository,
          sourceCommit: provenance.source_commit,
          clientVersion: provenance.client_version,
          sourceContentSha256: hash,
          objectSha256: canonicalJsonSha256({
            provider: provenance.importer_version,
            source: source.sourceUrl,
            ...(native
              ? {
                  path: texture,
                  vpk: extraction!.vpk.sha256,
                  client: extraction!.clientVersion,
                  revision: extraction!.sourceRevision,
                }
              : {}),
            hash,
            variants: variants.map((v) => v.contentSha256),
          }),
          providerVersion: provenance.importer_version,
          metadata: provenance,
          variants,
        },
      });
    }
  };
  await Promise.all(Array.from({ length: 8 }, run));
  if (missing.length && (!allowPartial || !bindings.length))
    throw new Error(`Missing native item images: ${missing.sort().join(", ")}`);
  const nativeCount = bindings.filter((b) => b.asset.clientVersion).length;
  const repositories = [
    ...new Set(bindings.map((b) => b.asset.sourceRepository)),
  ].sort();
  const additionalSources = bindings
    .filter((b) => b.asset.sourceCommit)
    .map((b) => ({
      item: b.key,
      repository: b.asset.sourceRepository,
      commit: b.asset.sourceCommit,
      hash: b.asset.sourceContentSha256,
    }))
    .sort((a, b) => a.item.localeCompare(b.item));
  return {
    bindings: bindings.sort((a, b) => a.key.localeCompare(b.key)),
    source: {
      providerVersion: ITEM_ASSET_PROVIDER,
      ...(missing.length ? { missing: missing.sort() } : {}),
      sourceRepository:
        repositories.length === 1 ? repositories[0] : "multiple",
      ...(repositories.length > 1 ? { repositories } : {}),
      ...(nativeCount
        ? {
            native: {
              clientVersion: extraction!.clientVersion,
              sourceRevision: extraction!.sourceRevision,
              vpkSha256: extraction!.vpk.sha256,
              count: nativeCount,
            },
          }
        : {}),
      ...(additionalSources.length ? { additionalSources } : {}),
      clientVersion:
        nativeCount === bindings.length ? extraction!.clientVersion : null,
    },
  };
}
