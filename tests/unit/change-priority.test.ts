import { afterEach, expect, it, vi } from "vitest";
import {
  prioritizePage,
  runPageComparison,
  yieldToPage,
} from "@/server/services/change-priority";

vi.mock("server-only", () => ({}));

afterEach(() => vi.useRealTimers());

it("gives the next page the event loop until its response completes", async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  const after = vi.fn((done: () => void) => {
    finish = done;
  });
  prioritizePage(after);
  expect(after).not.toHaveBeenCalled();
  const ready = vi.fn();
  const old = runPageComparison(async () => {
    expect(yieldToPage()).toBeUndefined();
    await Promise.resolve();
    const endpoint = async () => {
      await yieldToPage();
      ready();
    };
    await Promise.all([endpoint(), endpoint()]);
    return "complete";
  });
  prioritizePage(after);
  expect(yieldToPage()).toBeUndefined();
  await runPageComparison(async () => {
    expect(yieldToPage()).toBeUndefined();
  });
  prioritizePage(after);
  expect(after).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(24);
  expect(ready).not.toHaveBeenCalled();
  finish();
  await expect(old).resolves.toBe("complete");
  expect(ready).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
});

it("never extends the pause during continuous navigation or a stalled response", async () => {
  vi.useFakeTimers();
  const finished = vi.fn();
  const after = vi.fn();
  const comparison = runPageComparison(async () => {
    await Promise.resolve();
    await yieldToPage();
    prioritizePage(after);
    await yieldToPage();
    finished();
  });
  prioritizePage(after);
  await vi.advanceTimersByTimeAsync(179);
  prioritizePage(after);
  expect(finished).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(finished).toHaveBeenCalledOnce();
  expect(after).toHaveBeenCalledOnce();
  await comparison;
});

it("cleans up after a rejected comparison and preserves concurrent results", async () => {
  const after = vi.fn();
  const error = new Error("source unavailable");
  await expect(
    runPageComparison(async () => {
      throw error;
    }),
  ).rejects.toBe(error);
  prioritizePage(after);
  expect(after).not.toHaveBeenCalled();
  const jobs = ["first", "second"].map((x) =>
    runPageComparison(async () => {
      await Promise.resolve();
      await yieldToPage();
      return x;
    }),
  );
  prioritizePage((done) => done());
  await expect(Promise.all(jobs)).resolves.toEqual(["first", "second"]);
  prioritizePage(after);
  expect(after).not.toHaveBeenCalled();
});
