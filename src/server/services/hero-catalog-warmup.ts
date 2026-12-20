import "server-only";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";
import { readUnitSnapshot } from "@/server/repositories/units";

// Hints only. The repositories own the bounded caches and verify the current
// source for real requests, even when a previous hint completed successfully.
let preparing = false;
let prepared: string | undefined;

export async function warmHeroCatalog(meta: ActiveDatasetMeta) {
  const id = meta.datasetVersionId;
  if (preparing || prepared === id) return;
  preparing = true;
  try {
    if (await readUnitSnapshot(meta)) prepared = id;
  } catch {
    // A later hint can retry. Actual requests still report source errors.
  } finally {
    preparing = false;
  }
}
