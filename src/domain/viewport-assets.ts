/** Keep these sizes in sync with the actual catalog image components. */
export const HERO_PORTRAIT_SIZES =
  "(min-width: 640px) 96px, (min-width: 360px) 25vw, 33vw";
export const VIEWPORT_CATALOGS = [
  "heroes",
  "abilities",
  "units",
  "items",
] as const;
export type ViewportCatalog = (typeof VIEWPORT_CATALOGS)[number];
export interface ViewportAsset {
  src: string;
  sizes: string;
  /** Map markers are revisioned originals drawn directly on Canvas. */
  unoptimized?: true;
}
export interface ViewportManifest {
  assets: ViewportAsset[];
  rasters?: { url: string; heightPalette?: boolean }[];
}

export const MAX_VIEWPORT_ITEMS = 192;
/** Largest visible row of the hero skill grid (xl:grid-cols-3). */
export const HERO_SKILL_ROW_SIZE = 3;
export const HERO_SKILL_SIZES = "56px";

export function abilityIconSrc(internalName: string, assetVersion: string) {
  return `/valve-assets/ability/${internalName}?v=${encodeURIComponent(assetVersion)}`;
}

export function firstSkillImages(
  visible: readonly { internal_name: string }[],
  assetVersion: string,
): ViewportAsset[] {
  return visible.slice(0, HERO_SKILL_ROW_SIZE).map((ability) => ({
    src: abilityIconSrc(ability.internal_name, assetVersion),
    sizes: HERO_SKILL_SIZES,
  }));
}

/** Conservative first-screen budget, including a partial row. */
export function viewportAssetLimit(
  entity: ViewportCatalog,
  width: number,
  height: number,
) {
  const columns =
    entity === "heroes"
      ? width >= 1400
        ? 15
        : width >= 1180
          ? 12
          : width >= 1024
            ? 10
            : width >= 768
              ? 8
              : width >= 640
                ? 6
                : width >= 360
                  ? 4
                  : 3
      : entity === "abilities"
        ? width >= 1400
          ? 8
          : width >= 1180
            ? 6
            : width >= 900
              ? 4
              : width >= 640
                ? 3
                : 2
        : width >= 1536
          ? 8
          : width >= 1280
            ? 6
            : width >= 768
              ? 4
              : width >= 640
                ? 3
                : 2;
  const rowHeight =
    entity === "heroes"
      ? (((Math.min(width, 1480) - 32) / columns - 4) * 9) / 16 + 4
      : entity === "abilities"
        ? 62
        : 74;
  return Math.min(
    MAX_VIEWPORT_ITEMS,
    Math.max(
      columns,
      Math.ceil(Math.max(0, height - 72) / rowHeight) * columns,
    ),
  );
}
