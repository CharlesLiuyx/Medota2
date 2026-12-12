import { z } from "zod";
import {
  assertRelativeFile,
  canonical,
  commitSchema,
  digest,
  hashSchema,
  sourceFileSchema,
} from "../data-sync/protocol";

export const kinds = [
  "heroes",
  "abilities",
  "facets",
  "units",
  "items",
  "images",
  "map",
  "navigation",
  "elevation",
  "regions",
  "native",
  "economy",
  "lanes",
  "icons",
] as const;
export const capabilities = [
  "snapshot",
  "vpk-source",
  "public-map",
  "public-images",
  "game-map",
  "game-images",
  "review",
] as const;
export type Capability = (typeof capabilities)[number];
export type Kind = (typeof kinds)[number];
const entry = z
  .object({
    client: z.string().regex(/^[0-9]{1,12}$/),
    commit: commitSchema,
    patch: z.string().regex(/^\d+\.\d+[a-z]?$/),
    revision: z.string().regex(/^\d+$/),
    kind: z.enum(kinds),
    origin: z.enum(["catalog", "sloppy", "local-map", "valve"]),
    source: commitSchema.optional(),
    mapSha1: commitSchema.optional(),
    count: z.number().int().nonnegative(),
    evidence: hashSchema,
    files: z.array(sourceFileSchema).max(512),
    needs: z
      .array(
        z
          .object({
            capability: z.enum(capabilities),
            reason: z.string().regex(/^[a-z0-9._-]{1,100}$/),
          })
          .strict(),
      )
      .max(2048),
  })
  .strict();
export type Entry = z.infer<typeof entry>;
export type Modules = Record<string, Entry>;
export const keyOf = (e: Pick<Entry, "client" | "kind">) =>
  e.client + "/" + e.kind;
export const manifestSchema = z
  .object({
    version: z.literal(1),
    snapshot: hashSchema,
    modules: z.record(z.string(), entry),
  })
  .strict()
  .superRefine(({ modules }, ctx) => {
    const seen = new Map<string, string>();
    for (const [key, m] of Object.entries(modules)) {
      const identity = canonical([m.commit, m.patch, m.revision]);
      const fail = (message: string) =>
        ctx.addIssue({ code: "custom", message: key + " " + message });
      if (
        key !== keyOf(m) ||
        (seen.has(m.client) && seen.get(m.client) !== identity)
      )
        fail("incompatible catalog identity");
      seen.set(m.client, identity);
      const paths = new Set<string>();
      for (const f of m.files) {
        assertRelativeFile(f.path);
        const lower = f.path.toLowerCase();
        if (
          paths.has(lower) ||
          /[<>:"|?*]/.test(f.path) ||
          f.bytes > 64 * 1024 * 1024 ||
          f.bytes === 0 ||
          f.path
            .split("/")
            .some((p) =>
              /^(?:\.git|con|prn|aux|nul|com\d|lpt\d)(?:\.|$)|\.$/i.test(p),
            )
        )
          fail("invalid file");
        paths.add(lower);
      }
      if (m.files.length && m.evidence !== digest(m.files))
        fail("file identity mismatch");
      if (m.origin === "catalog" && m.files.length)
        fail("catalog references must use the locked snapshot");
      if (m.origin === "sloppy" && (!m.source || !m.mapSha1))
        fail("missing pinned public source");
      if (m.origin !== "catalog" && !m.files.length) fail("empty supplement");
      if (
        [
          "navigation",
          "elevation",
          "regions",
          "native",
          "economy",
          "lanes",
        ].includes(m.kind) &&
        m.files.length
      ) {
        const map = modules[m.client + "/map"];
        if (!map || !map.mapSha1 || map.mapSha1 !== m.mapSha1)
          fail("map dependency mismatch");
      }
    }
  });
export type Manifest = z.infer<typeof manifestSchema>;
export const empty = (snapshot: string): Manifest => ({
  version: 1,
  snapshot,
  modules: {},
});
export const sorted = (files: Entry["files"]) =>
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
export function changes(a: Manifest, b: Manifest) {
  if (a.snapshot !== b.snapshot) throw Error("Snapshot baseline mismatch");
  return [...new Set([...Object.keys(a.modules), ...Object.keys(b.modules)])]
    .sort()
    .filter(
      (k) => digest(a.modules[k] ?? null) !== digest(b.modules[k] ?? null),
    );
}
export function merge(base: Manifest, local: Manifest, remote: Manifest) {
  const ours = changes(base, local),
    theirs = new Set(changes(base, remote));
  const conflicts = ours.filter(
    (k) =>
      theirs.has(k) &&
      digest(local.modules[k] ?? null) !== digest(remote.modules[k] ?? null),
  );
  if (conflicts.length)
    throw Error(
      "Concurrent module edits require review: " + conflicts.join(", "),
    );
  const modules = { ...remote.modules };
  for (const k of ours) {
    if (local.modules[k]) modules[k] = local.modules[k];
    else delete modules[k];
  }
  return manifestSchema.parse({ ...remote, modules });
}
export function objects(m: Manifest) {
  const files = new Map<string, Entry["files"][number]>();
  for (const e of Object.values(m.modules))
    for (const f of e.files) {
      if (files.has(f.sha256) && files.get(f.sha256)?.bytes !== f.bytes)
        throw Error("Conflicting object sizes");
      files.set(f.sha256, f);
    }
  return files;
}
export function preview(from: Manifest, to: Manifest) {
  const existing = objects(from);
  const added = [...objects(to).values()].filter(
    (f) => !existing.has(f.sha256),
  );
  return {
    snapshot: to.snapshot,
    from: digest(from),
    to: digest(to),
    changed: changes(from, to),
    objects: added.length,
    bytes: added.reduce((sum, f) => sum + f.bytes, 0),
  };
}
export function tasks(m: Manifest, available: Set<Capability>) {
  return Object.keys(m.modules)
    .sort()
    .flatMap((key) =>
      m.modules[key].needs.map((n) => ({
        key,
        ...n,
        local: available.has(n.capability),
      })),
    );
}
