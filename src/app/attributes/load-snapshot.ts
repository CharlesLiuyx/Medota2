import "server-only";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";

// The common definitions and formulas only need the admitted source commit.
// Let them stream before loading the much larger evidence and owner index.
export async function loadAttributeSnapshot(meta: ActiveDatasetMeta) {
  await yieldToRequests();
  const { readAttributeSnapshot } =
    await import("@/server/repositories/attributes");
  return readAttributeSnapshot(meta);
}
