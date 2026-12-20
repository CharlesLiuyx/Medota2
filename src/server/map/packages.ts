import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { mapPackageSchema, type MapPackage } from "@/domain/map/schema";
import { ResourceCache } from "@/lib/resource-cache";
import { insideFile, sha256 } from "@/importers/dota-map/files";

export const mapCollectionSchema = z
  .object({
    schemaVersion: z.literal(1),
    defaultVersion: z.string(),
    versions: z
      .array(
        z.object({
          id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/),
          patch: z.string().regex(/^\d+\.\d+[a-z]?$/),
          clientVersion: z.string().nullable(),
          path: z.string().min(1),
          revision: z.string().regex(/^[a-f0-9]{64}$/),
        }),
      )
      .min(1),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.versions.map((p) => p.id)).size !== v.versions.length)
      ctx.addIssue({ code: "custom", message: "Duplicate map version ID" });
    if (!v.versions.some((p) => p.id === v.defaultVersion))
      ctx.addIssue({ code: "custom", message: "Default map version missing" });
  });
export async function readCollection(file: string) {
  return mapCollectionSchema.parse(JSON.parse(await readFile(file, "utf8")));
}
// The parsed map is immutable. Check the current file and collection on every
// read, including reads for individual images. Only reuse the schema projection.
function createParsedMaps() {
  return new ResourceCache<MapPackage>({
    entries: 3,
    bytes: 24 * 1024 * 1024,
  });
}
// A warmed page and the first texture request may use different bundles.
// The cache holds no collection pointers, file contents or access decisions.
const runtime = globalThis as typeof globalThis & {
  medota2ParsedMaps?: ResourceCache<MapPackage>;
};
const parsedMaps =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2ParsedMaps ??= createParsedMaps())
    : createParsedMaps();
export async function loadMapPackage(
  collectionPath: string | undefined,
  legacyPath: string | undefined,
  id?: string,
) {
  let root: string;
  let selected:
    z.infer<typeof mapCollectionSchema>["versions"][number] | undefined;
  if (collectionPath) {
    const collection = await readCollection(collectionPath);
    selected = collection.versions.find(
      (v) => v.id === (id ?? collection.defaultVersion),
    );
    if (!selected) return null; // Never substitute another version for an explicit selection.
    const file = await insideFile(
      dirname(resolve(collectionPath)),
      `${selected.path}/map.json`,
    );
    root = dirname(file);
  } else {
    if (!legacyPath || id) return null;
    root = resolve(legacyPath);
  }
  const bytes = await readFile(resolve(root, "map.json"));
  const revision = sha256(bytes);
  if (selected && selected.revision !== revision)
    throw new Error("Map collection identity/checksum mismatch");
  const map = await parsedMaps.get(JSON.stringify([root, revision]), async () =>
    mapPackageSchema.parse(JSON.parse(bytes.toString("utf8"))),
  );
  if (
    selected &&
    (selected.patch !== map.provenance.public_source?.patch ||
      selected.clientVersion !== map.provenance.client_version)
  )
    throw new Error("Map collection identity/checksum mismatch");
  return { root, map, revision, id: selected?.id };
}
export async function loadMapAsset(
  collectionPath: string | undefined,
  legacyPath: string | undefined,
  id: string | undefined,
  name: string,
  revision: string | null,
) {
  const pkg = await loadMapPackage(collectionPath, legacyPath, id);
  if (!pkg || pkg.revision !== revision) return null;
  const asset =
    name === "overview.webp"
      ? pkg.map.image
      : pkg.map.rasterLayers.find((l) => l.file === name);
  if (!asset) return null;
  const bytes = await readCheckedImage(pkg.root, asset);
  return { bytes, revision: pkg.revision, sha256: asset.sha256 };
}

async function readCheckedImage(
  root: string,
  asset: { file: string; sha256: string },
) {
  const bytes = await readFile(await insideFile(root, asset.file));
  if (sha256(bytes) !== asset.sha256)
    throw new Error("Map asset checksum mismatch");
  return bytes;
}

/** Only the two small overlay images can travel with the scene. Larger
 * images or failed reads keep the normal checked HTTP path. */
export async function smallRasterBytes(
  root: string,
  layer: Pick<MapPackage["rasterLayers"][number], "file" | "sha256">,
) {
  const bytes = await readCheckedImage(root, layer);
  return bytes.length <= 16 * 1024 ? bytes.toString("base64") : undefined;
}
