import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  empty,
  merge,
  manifestSchema,
  preview,
  tasks,
  type Entry,
  type Manifest,
} from "@/development/peers/protocol";
import { add, load, save, check } from "@/development/peers/storage";
import { exchange } from "@/development/peers/exchange";
import { digest } from "@/development/data-sync/protocol";

const snapshot = "1".repeat(64);
function entry(kind: Entry["kind"], n = 1): Entry {
  return {
    client: "7028",
    patch: "7.42a",
    commit: "a".repeat(40),
    revision: "11335367",
    kind,
    origin: "catalog",
    count: n,
    files: [],
    evidence: digest(n),
    needs: [],
  };
}
describe("peer protocol", () => {
  it("merges independent changes symmetrically, detects deletions and incompatible inputs", () => {
    const a = empty(snapshot),
      b = empty(snapshot),
      base = empty(snapshot);
    a.modules["7028/items"] = entry("items");
    b.modules["7028/units"] = entry("units");
    expect(merge(base, a, b)).toEqual(merge(base, b, a));
    expect(merge(base, a, a)).toEqual(a);
    expect(preview(a, a).changed).toEqual([]);
    expect(() => merge(base, a, empty("2".repeat(64)))).toThrow(/baseline/);
    b.modules["7028/items"] = entry("items", 2);
    expect(() => merge(base, a, b)).toThrow(/7028\/items/);
    expect(() => merge(a, base, b)).toThrow(/review/);
    b.modules["7028/units"].commit = "b".repeat(40);
    expect(() => manifestSchema.parse(b)).toThrow(/identity/);
    a.modules["7028/items"].needs = [
      { reason: "icon", capability: "game-images" },
    ];
    expect(tasks(a, new Set())[0].local).toBe(false);
    expect(tasks(a, new Set(["game-images"]))[0].local).toBe(true);
  });
  it("rejects traversal, dependencies and forged evidence", () => {
    const m = empty(snapshot);
    const f = { path: "../oops", bytes: 10, sha256: snapshot };
    m.modules["7028/navigation"] = {
      ...entry("navigation"),
      origin: "sloppy",
      files: [f],
      source: "f".repeat(40),
      mapSha1: "e".repeat(40),
    };
    expect(() => manifestSchema.parse(m)).toThrow(/path/);
    f.path = "map.gnv";
    expect(() => manifestSchema.parse(m)).toThrow(/file identity/);
    m.modules["7028/navigation"].evidence = digest([f]);
    expect(() => manifestSchema.parse(m)).toThrow(/dependency/);
  });
  it("exchanges real LFS objects between two independent nodes, keeps conflicting work and refuses damaged data", async () => {
    const d = await mkdtemp(resolve(tmpdir(), "peer test-"));
    try {
      const origin = resolve(d, "origin.git"),
        a = resolve(d, "node A"),
        b = resolve(d, "node B");
      execFileSync("git", ["init", "-q", "--bare", origin]);
      const url = pathToFileURL(origin).href;
      const sync = (root: string, mode: "pull" | "publish" | "plan") =>
        exchange(root, snapshot, url, mode, async (m: Manifest) =>
          check(root, m),
        );
      const edit = async (root: string, kind: Entry["kind"], data: string) => {
        const s = await load(root, snapshot),
          f = await add(root, "image.png", Buffer.from(data));
        s.local.modules["7028/" + kind] = {
          ...entry(kind),
          origin: "valve",
          files: [f],
          evidence: digest([f]),
        };
        await save(root, s);
        return f;
      };
      await edit(a, "images", "first");
      await sync(a, "publish");
      expect((await sync(b, "pull")).receivedBytes).toBe(5);
      expect((await sync(b, "pull")).receivedBytes).toBe(0);
      await edit(a, "images", "second");
      await edit(b, "icons", "third");
      await sync(b, "publish");
      expect((await sync(a, "publish")).outgoing.bytes).toBe(6);
      await sync(b, "pull");
      expect((await load(a, snapshot)).local).toEqual(
        (await load(b, snapshot)).local,
      );
      const file = await edit(a, "icons", "fourth");
      await edit(b, "icons", "fifth");
      await sync(b, "publish");
      await expect(sync(a, "pull")).rejects.toThrow(/review/);
      const state = await load(a, snapshot);
      expect(state.local.modules["7028/icons"].files[0]).toEqual(file);
      await writeFile(resolve(a, "objects", file.sha256), "spoilt");
      await expect(check(a, state.local)).rejects.toThrow(/checksum/);
    } finally {
      await rm(d, { recursive: true, force: true });
    }
  }, 60000);
});
