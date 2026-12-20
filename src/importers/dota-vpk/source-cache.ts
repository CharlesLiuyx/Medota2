import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { ResourceCache } from "@/lib/resource-cache";
import type { parseKeyValues } from "@/importers/keyvalues/parser";
import type { adaptItems } from "./item-adapter";
import { unitTokens, type adaptUnits } from "./unit-adapter";

type ItemSnapshot = ReturnType<typeof adaptItems> & {
  provenance: object;
  itemIds: Map<string, number>;
  popularRaw: ReturnType<typeof parseKeyValues> | null;
  neutralRaw: ReturnType<typeof parseKeyValues> | null;
};
type UnitSnapshot = ReturnType<typeof adaptUnits> & { provenance: object };

function createCaches() {
  // Alternating earlier releases still needs the common target. Let three
  // starting points coexist with it under the same per-catalog byte cap.
  const limits = { entries: 4, bytes: 48 * 1024 * 1024 };
  return {
    items: new ResourceCache<ItemSnapshot | null>(limits),
    units: new ResourceCache<UnitSnapshot | null>(limits),
    dictionaries: new ResourceCache<string>({
      entries: 2,
      bytes: 8 * 1024 * 1024,
      sizeOf: (text) => text.length * 2,
    }),
    tokens: new ResourceCache<Record<string, string>>({
      entries: 4,
      bytes: 16 * 1024 * 1024,
    }),
  };
}

// Next loads the same readers in separate page and API module graphs. Share
// only immutable file projections, with one budget per deployed process.
// Keeping development local to the module also invalidates adapters on HMR.
const runtime = globalThis as typeof globalThis & {
  medota2VpkSources?: ReturnType<typeof createCaches>;
};
const sources =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2VpkSources ??= createCaches())
    : createCaches();
export const itemSnapshots = sources.items;
export const unitSnapshots = sources.units;

const exec = promisify(execFile);
export const dictionaryPaths: readonly string[] = [
  "resource/localization/abilities_schinese.txt",
  "resource/localization/abilities_english.txt",
];

/** Both readers verify the root independently before sharing immutable Git blobs. */
export async function snapshotReader(
  root: string,
  commit: string,
  steamHash: string,
) {
  if (!/^[a-f0-9]{40}$/u.test(commit)) return;
  const read = async (path: string) =>
    (
      await exec("git", ["-C", root, "show", `${commit}:${path}`], {
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        timeout: 5000,
      })
    ).stdout;
  const steam = await read("steam.inf");
  if (createHash("sha256").update(steam).digest("hex") !== steamHash) return;
  return (path: string) =>
    dictionaryPaths.includes(path)
      ? sources.dictionaries.get(
          JSON.stringify([root, commit, steamHash, path]),
          () => read(path),
          60_000,
        )
      : read(path);
}

/** Parse identical localization bytes only once, before applying any
 * commit-specific name supplements. Each reader still verifies its source. */
export function cachedUnitTokens(text: string) {
  const hash = createHash("sha256").update(text).digest("hex");
  return (
    sources.tokens.peek(hash) ??
    sources.tokens.set(hash, Object.freeze(unitTokens(text)))
  );
}
