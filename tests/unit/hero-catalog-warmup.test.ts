import { beforeEach, expect, it, vi } from "vitest";
import type { ActiveDatasetMeta } from "@/server/repositories/heroes";

const readUnitSnapshot = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/server/repositories/units", () => ({ readUnitSnapshot }));

const a = {
  datasetVersionId: "a",
  sourceCommit: "a".repeat(40),
} as ActiveDatasetMeta;
const b = {
  datasetVersionId: "b",
  sourceCommit: "b".repeat(40),
} as ActiveDatasetMeta;

beforeEach(() => {
  vi.resetModules();
  readUnitSnapshot.mockReset().mockResolvedValue({});
});

it("prepares one visible catalog at a time and skips completed hints", async () => {
  const { warmHeroCatalog } =
    await import("@/server/services/hero-catalog-warmup");
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  readUnitSnapshot.mockReturnValueOnce(pending.then(() => ({})));
  const first = warmHeroCatalog(a);
  await warmHeroCatalog(a);
  await warmHeroCatalog(b);
  expect(readUnitSnapshot).toHaveBeenCalledTimes(1);
  finish();
  await first;
  await warmHeroCatalog(a);
  await warmHeroCatalog(b);
  expect(readUnitSnapshot.mock.calls).toEqual([[a], [b]]);
});

it("allows a later hint to retry missing and failed sources", async () => {
  const { warmHeroCatalog } =
    await import("@/server/services/hero-catalog-warmup");
  readUnitSnapshot
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(null);
  for (let i = 0; i < 4; i++) await warmHeroCatalog(a);
  expect(readUnitSnapshot).toHaveBeenCalledTimes(3);
});
