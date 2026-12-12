import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { blobPath, putBlob, verifiedFile } from "../data-sync/files";
import {
  canonical,
  digest,
  commitSchema,
  assertPublishableText,
} from "../data-sync/protocol";
import { blob, check, load, save } from "./storage";
import {
  manifestSchema,
  merge,
  empty,
  objects,
  preview,
  type Manifest,
} from "./protocol";

const attrs =
  "payload/* filter=lfs diff=lfs merge=lfs -text\n*.json text eol=lf\n";
const pointer = (f: { sha256: string; bytes: number }) =>
  "version https://git-lfs.github.com/spec/v1\noid sha256:" +
  f.sha256 +
  "\nsize " +
  f.bytes;
// Use a dedicated object index. Never check out files supplied by a peer or
// stage changes in the application repository.
async function connect(dir: string, remote: string) {
  await mkdir(dir, { recursive: true });
  const git = async (...args: string[]) =>
    (
      await promisify(execFile)(
        "git",
        [
          "-C",
          dir,
          "-c",
          "core.autocrlf=false",
          "-c",
          "core.hooksPath=" + resolve(dir, ".git", "disabled-hooks"),
          ...args,
        ],
        {
          env: {
            ...process.env,
            GIT_LFS_SKIP_SMUDGE: "1",
            GIT_TERMINAL_PROMPT: "0",
          },
          timeout: 300000,
          maxBuffer: 16 * 1024 * 1024,
        },
      )
    ).stdout.trim();
  if (!existsSync(resolve(dir, ".git"))) {
    await git("init", "-q");
    await git("remote", "add", "origin", remote);
    await git("config", "--local", "lfs.storage", resolve(dir, ".git/lfs"));
  }
  if (
    (await git("remote", "get-url", "origin")) !== remote ||
    (await git("remote", "get-url", "--push", "origin")) !== remote
  )
    throw Error("Peer remote changed");
  return git;
}
async function receive(
  root: string,
  dir: string,
  remote: string,
  ref: string,
  previous: string | null,
  snapshot: string,
  expected?: string,
) {
  const git = await connect(dir, remote);
  const line = await git("ls-remote", "--refs", "origin", ref);
  if (!line) {
    if (previous || expected) throw Error("Peer branch disappeared");
    return { head: null, manifest: empty(snapshot), bytes: 0, git };
  }
  const head = commitSchema.parse(line.split(/\s+/)[0]);
  if (expected && head !== expected)
    throw Error("Remote moved after push. Pull and revalidate.");
  await git("fetch", "--no-tags", "origin", ref);
  if ((await git("rev-parse", "FETCH_HEAD")) !== head)
    throw Error("Peer branch moved. Retry.");
  if (previous) await git("merge-base", "--is-ancestor", previous, head);
  const text = await git("show", head + ":index.json");
  const manifest = manifestSchema.parse(JSON.parse(text));
  if (
    manifest.snapshot !== snapshot ||
    text !== canonical(manifest) ||
    (await git("show", head + ":.gitattributes")) !== attrs.trim()
  )
    throw Error("Unexpected peer manifest or attributes");
  const all = [...objects(manifest).values()];
  const missing = [];
  for (const f of all) {
    if ((await git("show", head + ":payload/" + f.sha256)) !== pointer(f))
      throw Error("Incorrect peer LFS pointer");
    if (existsSync(blobPath(root, f.sha256))) await blob(root, f);
    else missing.push(f);
  }
  // Limit argv size on Windows. LFS downloads only OIDs absent from this cache.
  for (let i = 0; i < missing.length; i += 80) {
    const batch = missing.slice(i, i + 80);

    await git(
      "lfs",
      "fetch",
      "--include=" + batch.map((f) => "payload/" + f.sha256).join(","),
      "--exclude=",
      "origin",
      head,
    );
    for (const f of batch) {
      const hash = f.sha256;
      const data = await verifiedFile(
        resolve(
          dir,
          ".git/lfs/objects",
          hash.slice(0, 2),
          hash.slice(2, 4),
          hash,
        ),
        f,
      );
      await putBlob(root, data);
    }
  }
  return {
    manifest,
    head,
    bytes: missing.reduce((s, f) => s + f.bytes, 0),
    git,
  };
}
export async function exchange(
  root: string,
  snapshot: string,
  remote: string,
  mode: "pull" | "publish" | "plan",
  verify: (m: Manifest) => Promise<void>,
  baseline?: Manifest,
) {
  const state = await load(root, snapshot);
  const dir = resolve(root, "transport"),
    ref = "refs/heads/modules/v1/" + snapshot;
  const incoming = await receive(root, dir, remote, ref, state.head, snapshot);
  if (mode === "pull" && !incoming.head)
    throw Error("No published modules for this snapshot");
  // Two first-time collectors may both have populated their catalog entries
  // before either has seen the new ref. Their common ancestor is the lock.
  const shared =
    baseline &&
    !state.head &&
    incoming.head &&
    Object.keys(state.local.modules).length
      ? baseline
      : state.base;
  const local = merge(shared, state.local, incoming.manifest);
  await check(root, local);
  await verify(local);
  const delta = preview(incoming.manifest, local);
  const result = {
    ref,
    receivedBytes: incoming.bytes,
    received: preview(state.base, incoming.manifest),
    outgoing: delta,
  };
  if (mode === "plan") return result;
  let head = incoming.head;
  if (mode === "publish" && delta.changed.length) {
    const { git } = incoming;
    const text = canonical(local);
    assertPublishableText(text, "peer index");
    if (head) await git("read-tree", head);
    else await git("read-tree", "--empty");
    await writeFile(resolve(dir, ".gitattributes"), attrs);
    await writeFile(resolve(dir, "index.json"), text + "\n");
    await git("add", "--", ".gitattributes", "index.json");
    const known = objects(incoming.manifest);
    const fresh = [...objects(local).values()].filter(
      (f) => !known.has(f.sha256),
    );
    await mkdir(resolve(dir, "payload"), { recursive: true });
    for (const f of fresh)
      await writeFile(resolve(dir, "payload", f.sha256), await blob(root, f));
    for (let i = 0; i < fresh.length; i += 80)
      await git(
        "-c",
        "filter.lfs.process=git-lfs filter-process",
        "-c",
        "filter.lfs.required=true",
        "add",
        "--",
        ...fresh.slice(i, i + 80).map((f) => "payload/" + f.sha256),
      );
    const tree = await git("write-tree");
    for (const f of fresh)
      if ((await git("show", tree + ":payload/" + f.sha256)) !== pointer(f))
        throw Error("Missing LFS filter");
    const commit = await git(
      "-c",
      "user.name=Medota2 Data",
      "-c",
      "user.email=medota2@localhost",
      "commit-tree",
      tree,
      ...(head ? ["-p", head] : []),
      "-m",
      "Update " + delta.changed.length + " verified data modules",
    );
    // A concurrent writer wins by ordinary fast-forward rules. A failed push
    // leaves both the immutable local candidate and its original base intact.
    await git("update-ref", "refs/heads/candidate", commit);
    for (let i = 0; i < fresh.length; i += 80)
      await git(
        "lfs",
        "push",
        "--object-id",
        "origin",
        ...fresh.slice(i, i + 80).map((f) => f.sha256),
      );
    await git("push", "origin", commit + ":" + ref);
    head = commit;
  }
  if (mode === "publish" && head && head !== state.head) {
    const isolated = resolve(root, "verification");
    const back = await receive(
      isolated,
      resolve(isolated, "git"),
      remote,
      ref,
      state.head,
      snapshot,
      head,
    );
    if (digest(back.manifest) !== digest(local))
      throw Error("Peer readback mismatch");
  }
  await save(root, {
    head,
    base: mode === "publish" ? local : incoming.manifest,
    local,
  });
  return {
    ...result,
    head,
    local: digest(local),
    pending: mode === "pull" ? delta.changed : [],
  };
}
