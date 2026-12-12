import { mapGeometrySchema } from "@/domain/map/schema";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";
import { syncRoot, assertOwnedPath } from "./data-sync-state";
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const selection = z.object({
  snapshot: hash,
  content: hash.optional(),
  overlays: z
    .record(
      hash,
      z.object({
        source: z.string().regex(/^[a-f0-9]{40}$/),
        hash,
        geometry: mapGeometrySchema,
      }),
    )
    .optional(),
  coverage: z
    .record(z.string(), z.record(z.string(), z.number().int().nonnegative()))
    .optional(),
  index: hash,
  view: hash,
  base: hash,
  icons: z.record(
    z.string(),
    z.array(
      z.object({
        path: z.string(),
        sha256: hash,
        bytes: z.number().int().positive(),
        localArtwork: z
          .object({
            client: z.string().regex(/^\d{1,12}$/),
            revision: z.string().regex(/^\d+$/),
            verification: z.literal("pending"),
          })
          .optional(),
      }),
    ),
  ),
});
const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");
export async function peerPreview() {
  const origin = process.env.DOTA_MAP_COLLECTION_PATH;
  if (
    !origin ||
    process.env.MEDOTA2_STAGE !== "stg" ||
    !["local-review", "development"].includes(
      process.env.MEDOTA2_ENVIRONMENT ?? "",
    ) ||
    process.env.MEDOTA2_WORKBENCH_MAPS_ONLY === "1"
  )
    return null;
  try {
    const id = hash.parse(
      JSON.parse(
        await readFile(
          resolve(/* turbopackIgnore: true */ "dev-data.lock.json"),
          "utf8",
        ),
      ).snapshotId,
    );
    const root = assertOwnedPath(resolve(syncRoot(), "peers", id));
    const s = selection.parse(
      JSON.parse(
        await readFile(assertOwnedPath(resolve(root, "preview.json")), "utf8"),
      ),
    );
    if (id !== s.snapshot || sha(await readFile(origin)) !== s.base)
      return null;
    const collection = assertOwnedPath(
      resolve(root, "views", s.view, "versions.json"),
    );
    if (sha(await readFile(collection)) !== s.index)
      throw Error("Damaged preview collection");
    return {
      collection,
      index: s.index,
      content: s.content,
      coverage: s.coverage,
      overlays: s.overlays,
      icons: s.icons,
      root,
      view: s.view,
    };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
