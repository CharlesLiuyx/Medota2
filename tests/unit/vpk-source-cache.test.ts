import { createHash } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import {
  dictionaryPaths,
  itemSnapshots,
  snapshotReader,
  unitSnapshots,
} from "@/importers/dota-vpk/source-cache";

const show = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({
  execFile: (
    _command: string,
    args: string[],
    _options: unknown,
    done: (error: Error | null, result?: { stdout: string }) => void,
  ) => {
    const [, root, , object] = args;
    Promise.resolve()
      .then(() => show(root, object))
      .then(
        (stdout) => done(null, { stdout }),
        (error) => done(error),
      );
  },
}));

const commit = "a".repeat(40);
const steamHash = createHash("sha256").update("steam").digest("hex");
const [zh, en] = dictionaryPaths;
it("keeps the current endpoint and three alternates within the snapshot limit", () => {
  for (const cache of [itemSnapshots, unitSnapshots]) {
    const keys = ["target", "a", "b", "c", "d"];
    try {
      for (const key of keys.slice(0, 4)) cache.set(key, null);
      expect(cache.has("target")).toBe(true);
      cache.set("d", null);
      expect(cache.has("a")).toBe(false);
      for (const key of ["target", "b", "c", "d"])
        expect(cache.has(key)).toBe(true);
    } finally {
      for (const key of keys) cache.delete(key);
    }
  }
});

beforeEach(() => {
  show
    .mockReset()
    .mockImplementation((root: string, object: string) =>
      object.endsWith(":steam.inf") ? "steam" : root + object,
    );
});

it("verifies each root before coalescing only the two shared Git dictionaries", async () => {
  const first = await snapshotReader("one", commit, steamHash);
  const second = await snapshotReader("one", commit, steamHash);
  expect(show).toHaveBeenCalledTimes(2);
  const text = "one" + commit + ":" + zh;
  expect(await Promise.all([first!(zh), second!(zh)])).toEqual([text, text]);
  expect(await first!(zh)).toBe(text);
  expect(show).toHaveBeenCalledTimes(3);
  expect(await second!(en)).toBe("one" + commit + ":" + en);
  await first!("scripts/npc/items.txt");
  await second!("scripts/npc/items.txt");
  expect(show).toHaveBeenCalledTimes(6);
  expect(await snapshotReader("one", commit, "bad digest")).toBeUndefined();
  expect(await snapshotReader("one", "HEAD", steamHash)).toBeUndefined();
  expect(show).toHaveBeenCalledTimes(7);
  const differentRoot = await snapshotReader("two", commit, steamHash);
  expect(await differentRoot!(zh)).toBe("two" + commit + ":" + zh);
  const next = "b".repeat(40);
  const differentCommit = await snapshotReader("two", next, steamHash);
  expect(await differentCommit!(zh)).toBe("two" + next + ":" + zh);
});

it("retries missing Git objects and expires successful reads", async () => {
  const read = await snapshotReader("retry", commit, steamHash);
  show.mockRejectedValueOnce(new Error("missing"));
  await expect(read!(zh)).rejects.toThrow("missing");
  expect(await read!(zh)).toBe("retry" + commit + ":" + zh);
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now + 60_001);
  try {
    await read!(zh);
    expect(show).toHaveBeenCalledTimes(4);
  } finally {
    clock.mockRestore();
  }
});
