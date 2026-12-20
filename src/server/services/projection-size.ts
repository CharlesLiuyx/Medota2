import "server-only";
import { setImmediate } from "node:timers/promises";

/** UTF-8 JSON bytes inside an array's brackets. Count in batches to bound
 * temporary strings and allow unrelated requests to run during cold builds. */
export async function arrayContentBytes(
  rows: readonly unknown[],
  yieldToRequests: () => Promise<void> = setImmediate,
) {
  let bytes = 0;
  for (let i = 0; i < rows.length; i += 128) {
    await yieldToRequests();
    bytes += Buffer.byteLength(JSON.stringify(rows.slice(i, i + 128))) - 2;
    if (i) bytes++; // Comma between adjacent batches.
  }
  return bytes;
}

/** The first few common attributes can contain most of the entire index.
 * Counting 128 outer entries together would still serialize tens of MiB.
 * Keep each array's brackets in the parent and count large lists separately. */
export async function attributeEntryBytes(
  entries: readonly { relations: readonly unknown[] }[],
) {
  const large: (readonly unknown[])[] = [];
  const rows = entries.map((entry) => {
    if (entry.relations.length <= 32) return entry;
    large.push(entry.relations);
    return { ...entry, relations: [] };
  });
  let bytes = await arrayContentBytes(rows);
  for (const list of large) bytes += await arrayContentBytes(list);
  return bytes;
}
