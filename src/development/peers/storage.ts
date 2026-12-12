import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  atomicJson,
  putBlob,
  verifiedFile,
  blobPath,
} from "../data-sync/files";
import {
  canonical,
  commitSchema,
  digest,
  hashSchema,
  assertPublishableText,
} from "../data-sync/protocol";
import {
  empty,
  manifestSchema,
  objects,
  type Manifest,
  type Entry,
} from "./protocol";
import { syncRoot } from "@/config/data-sync-state";

const stateSchema = z
  .object({
    head: commitSchema.nullable(),
    base: hashSchema,
    local: hashSchema,
  })
  .strict();
export type PeerState = {
  head: string | null;
  base: Manifest;
  local: Manifest;
};
export const directory = (snapshot: string) =>
  resolve(syncRoot(), "peers", hashSchema.parse(snapshot));
export const blob = (root: string, f: Entry["files"][number]) =>
  verifiedFile(blobPath(root, f.sha256), f);
export async function add(root: string, path: string, data: Buffer) {
  return { path, ...(await putBlob(root, data)) };
}
export async function check(root: string, m: Manifest) {
  manifestSchema.parse(m);
  for (const f of objects(m).values()) await blob(root, f);
}
export async function save(root: string, state: PeerState) {
  if (state.base.snapshot !== state.local.snapshot)
    throw Error("Different peer baselines");
  for (const m of [state.base, state.local]) {
    const text = canonical(manifestSchema.parse(m));
    assertPublishableText(text, "peer index");
    await putBlob(root, Buffer.from(text));
  }
  await atomicJson(
    resolve(root, "state.json"),
    stateSchema.parse({
      head: state.head,
      base: digest(state.base),
      local: digest(state.local),
    }),
  );
}
export async function load(root: string, snapshot: string): Promise<PeerState> {
  let bytes: string;
  try {
    bytes = await readFile(resolve(root, "state.json"), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return { head: null, local: empty(snapshot), base: empty(snapshot) };
  }
  const state = stateSchema.parse(JSON.parse(bytes));
  async function get(hash: string) {
    const m = manifestSchema.parse(
      JSON.parse(await readFile(blobPath(root, hash), "utf8")),
    );
    if (m.snapshot !== snapshot || digest(m) !== hash)
      throw Error("Peer index identity mismatch");
    return m;
  }
  return {
    head: state.head,
    local: await get(state.local),
    base: await get(state.base),
  };
}
