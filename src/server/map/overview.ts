import { sha256 } from "@/importers/dota-map/files";
import { ResourceCache } from "@/lib/resource-cache";

// Keep the initial fit-to-window drawing independent of the full zoom texture.
// Only one bounded transform is accepted. Changing it requires a new URL.
export const overviewSize = 1536;
export function fittedOverviewUrl(revision: string, id?: string) {
  return `/map/assets/overview.webp?v=${revision}${id ? `&version=${encodeURIComponent(id)}` : ""}&size=${overviewSize}`;
}

function createOverviews() {
  return new ResourceCache<{ bytes: Buffer; sha256: string }>({
    entries: 3,
    bytes: 6 * 1024 * 1024,
    sizeOf: ({ bytes }) => bytes.length,
  });
}

// A page and a route handler can use different server module graphs. Share
// only the fitted bytes, never an admission decision or an unchecked file.
const runtime = globalThis as typeof globalThis & {
  medota2FittedMaps?: ReturnType<typeof createOverviews>;
};
const fitted =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2FittedMaps ??= createOverviews())
    : createOverviews();

export function hasFittedOverview(revision: string) {
  return fitted.has(revision);
}

/** Call only after verifying both the map revision and original image bytes. */
export function fitMapOverview(asset: { bytes: Buffer; revision: string }) {
  // The revision covers map.json including the exact original image digest.
  return fitted.get(asset.revision, async () => {
    const { default: sharp } = await import("sharp");
    const bytes = await sharp(asset.bytes)
      .resize(overviewSize, overviewSize, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 88, effort: 0 })
      .toBuffer();
    return { bytes, sha256: sha256(bytes) };
  });
}
