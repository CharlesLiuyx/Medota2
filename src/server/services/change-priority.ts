import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { setImmediate } from "node:timers/promises";

interface Comparison {
  pause?: Promise<void>;
}

// One allowance per already running comparison, including its two parallel
// endpoints. New comparisons never inherit another request's pause.
const current = new AsyncLocalStorage<Comparison>();
const interruptible = new Set<Comparison>();

export async function runPageComparison<T>(work: () => Promise<T>) {
  const job: Comparison = {};
  interruptible.add(job);
  try {
    return await current.run(job, work);
  } finally {
    interruptible.delete(job);
  }
}

// A competing page needs the same event loop for its reads and initial render.
// Resume at response completion, even when the visitor keeps navigating. The
// deadline also bounds the pause if the page streams a long response.
export function prioritizePage(after: (finish: () => void) => void) {
  if (!interruptible.size) return;
  let finish!: () => void;
  const pause = new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 180);
    finish = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  after(finish);
  for (const job of interruptible) job.pause = pause;
  interruptible.clear();
}

// Only comparison work participates. Never pause a shared repository loader:
// the requested page itself may be awaiting exactly that snapshot.
export function yieldToPage() {
  return current.getStore()?.pause;
}

export async function betweenBatches() {
  await setImmediate();
  await yieldToPage();
}

export async function runChangeBatches<T>(steps: Generator<void, T>) {
  let step = steps.next();
  while (!step.done) {
    await betweenBatches();
    step = steps.next();
  }
  return step.value;
}
