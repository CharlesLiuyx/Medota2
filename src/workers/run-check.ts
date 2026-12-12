import { execFile } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { hasPassed, selectUnits, unitKeys } from "@/development/check-units";
import { normalizeTestRunnerArgs } from "@/development/test-runner-args";
import { checkStages } from "@/development/check-scheduling";
import { checkPhaseTimer } from "@/development/check-timing";
import { withBrowserBatch } from "@/development/browser-batch";
import { prepareBrowserShards } from "@/development/browser-shards";
import { nativeCommand, normalizeNodePath } from "@/development/command";
import {
  changedFiles,
  createPlan,
  publicationPlan,
  executionPlan,
  parseArguments,
  unitSpec,
  type CheckTask,
} from "../../scripts/development/check-plan.mjs";
import {
  acquireLock,
  fingerprint,
  readJson,
  run,
  writeJson,
} from "@/development/runtime";

import {
  retryPlan,
  validateFailedCheck,
  type FailedCheck,
  type FailedCase,
} from "@/development/check-retry";

const exec = promisify(execFile);
let retryReceipt: FailedCheck | undefined;
const unitEntry = process.argv[2] === "--unit";
const args = unitEntry
  ? normalizeTestRunnerArgs(process.argv.slice(3))
  : process.argv.slice(2);
// Keep exact test files incremental too. Vitest-only filters (such as -t)
// still go to the original runner and never create evidence for a whole file.
const plannerFlags = new Set([
  "--plan",
  "--json",
  "--force",
  "--watch",
  "--extended",
]);
const paths = args.filter((arg) => !plannerFlags.has(arg));
const exact =
  unitEntry &&
  paths.length > 0 &&
  paths.every(
    (path) =>
      unitSpec.test(path.replaceAll("\\", "/").replace(/^\.\//, "")) &&
      existsSync(path),
  );
const direct =
  unitEntry &&
  !exact &&
  args.length > 0 &&
  !plannerFlags.has(args[0]) &&
  !["--files", "--base"].includes(args[0]);
const options = parseArguments(
  direct
    ? []
    : exact
      ? [...args.filter((arg) => plannerFlags.has(arg)), "--files", ...paths]
      : args,
);
if (unitEntry) {
  if (options.lane || options.publication || options.retryFailed)
    throw new Error(
      "Use pnpm check for lanes, publication or failure diagnosis.",
    );
  options.lane = "unit";
}
function selectedPlan() {
  const plan = createPlan(
    retryReceipt?.paths ?? options.files ?? changedFiles(options.base),
    { extended: retryReceipt?.extended ?? options.extended },
  );
  if (retryReceipt)
    return retryPlan(plan, retryReceipt, Boolean(process.env.CI));
  if (
    options.lane === "workbench" &&
    (process.env.CI || process.env.MEDOTA2_FIXTURE_BROWSER_BATCH === "1") &&
    plan.tasks.some((task) => task.id === "journeys")
  )
    throw new Error("工作台旅程须在本机运行，不能用 CI 样例替代。");
  return executionPlan(
    options.publication ? publicationPlan(plan, Boolean(process.env.CI)) : plan,
    options,
  );
}
let interrupted = false;
let persistInterruption: (() => void) | undefined;
const cancellation = new AbortController();
process.once("SIGINT", () => {
  interrupted = true;
  persistInterruption?.();
  cancellation.abort(new Error("Check interrupted."));
});
process.once("SIGTERM", () => {
  interrupted = true;
  persistInterruption?.();
  cancellation.abort(new Error("Check interrupted."));
});

let pnpmVersion: Promise<{ stdout: string }> | undefined;
async function environmentKey(): Promise<string> {
  const pnpm = nativeCommand("pnpm", ["--version"], process.env);
  // Tool versions are fixed for this process; source/config content is still
  // re-hashed before every batch and at completion.
  pnpmVersion ??= exec(pnpm.command, pnpm.args, { windowsHide: true });
  const versions = await Promise.all([
    pnpmVersion,
    exec("git", ["config", "--get", "core.autocrlf"]).catch(() => ({
      stdout: "unset",
    })),
  ]);
  // Keep local, CI, OS, architecture and relevant runtime configuration distinct.
  // Only store a digest of environment values; credentials never enter manifests.
  const environment = Object.entries(process.env)
    .filter(([key]) => /^(CI$|NODE_|MEDOTA2_|NEXT_|LANG$|TZ$)/.test(key))
    .map(([key, value]) => [
      key,
      key === "NODE_PATH" ? normalizeNodePath(value) : value,
    ])
    .sort();
  return createHash("sha256")
    .update(
      JSON.stringify({
        node: process.version,
        pnpm: versions[0].stdout.trim(),
        newline: versions[1].stdout.trim(),
        platform: process.platform,
        architecture: process.arch,
        environment,
      }),
    )
    .digest("hex");
}

async function taskKey(task: CheckTask, files?: Map<string, Buffer>) {
  const [environment, input] = await Promise.all([
    environmentKey(),
    fingerprint(
      task.inputs,
      files ? (path, bytes) => files.set(path, bytes) : undefined,
    ),
  ]);
  const key = createHash("sha256")
    .update(JSON.stringify({ task, input, environment }))
    .digest("hex");
  return { key, environment };
}

async function selection(task: CheckTask, paths: string[]) {
  const files = task.id === "unit" ? new Map<string, Buffer>() : undefined;
  const { key, environment } = await taskKey(task, files);
  const force = options.force || Boolean(retryReceipt);
  const units = files
    ? await selectUnits(await unitKeys(task, files, environment, paths), force)
    : undefined;
  const cachePath = resolve(".medota2/check-cache", `${key}.json`);
  const reused = units
    ? units.run.length === 0
    : task.kind === "static" && !force && (await hasPassed(cachePath, key));
  return { key, cachePath, units, reused };
}

async function check(): Promise<boolean> {
  let plan = selectedPlan();
  if (options.plan || options.json) {
    const task = plan.tasks.find((candidate) => candidate.id === "unit");
    const units = task ? (await selection(task, plan.paths)).units : undefined;
    console.log(JSON.stringify({ ...plan, units }, null, 2));
    return true;
  }
  if (!plan.tasks.length) {
    console.log("[skip] 所选范围没有需要执行的检查。");
    return true;
  }
  // Static tasks only read shared inputs and write independent/atomic evidence.
  // TypeScript already holds its own `types` lock for the incremental cache.
  const shared = plan.tasks.some((task) => task.kind !== "static");
  const release = shared
    ? await acquireLock("checks", undefined, cancellation.signal)
    : async () => {};
  if (shared) plan = selectedPlan();
  const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const evidence = resolve(".medota2/checks", runId, "run.json");
  const manifest = {
    schemaVersion: 1,
    runId,
    startedAt: new Date().toISOString(),
    status: "running",
    interruptedAt: undefined as string | undefined,
    error: undefined as string | undefined,
    purpose: retryReceipt ? "failure-diagnosis" : "verification",
    retryOf: options.retryFailed,
    extended: retryReceipt?.extended ?? options.extended,
    paths: plan.paths,
    tasks: [] as Array<{
      id: string;
      reason: string;
      status: string;
      key: string;
      durationMs: number;
      startedAt: string;
      command: string;
      args: string[];
      error?: string;
      failedCases?: FailedCase[];
      units?: { run: string[]; reused: string[] };
    }>,
  };
  // Check receipts are small. One synchronous atomic writer prevents an older
  // in-flight async rename from overwriting the signal handler's checkpoint.
  const save = (
    value: typeof manifest & { finishedAt?: string } = manifest,
  ) => {
    mkdirSync(dirname(evidence), { recursive: true });
    const temporary = `${evidence}.${process.pid}.checkpoint.tmp`;
    writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n", {
      mode: 0o600,
    });
    renameSync(temporary, evidence);
  };
  // "cancelling" means shutdown was requested, not that cleanup was confirmed.
  persistInterruption = () => {
    manifest.status = "interrupted";
    manifest.interruptedAt = new Date().toISOString();
    for (const entry of manifest.tasks) {
      if (entry.status !== "running") continue;
      entry.status = "cancelling";
      entry.durationMs = Date.now() - Date.parse(entry.startedAt);
    }
    try {
      save();
    } catch (error) {
      console.error("Could not persist interrupted check receipt:", error);
    }
  };
  let stale = false;
  const validateCompleted = async () => {
    for (const entry of manifest.tasks) {
      const task = plan.tasks.find((task) => task.id === entry.id)!;
      if (entry.key !== (await taskKey(task)).key) {
        entry.status = "stale";
        stale = true;
      }
    }
    if (JSON.stringify(plan) !== JSON.stringify(selectedPlan())) stale = true;
  };
  const executeTask = async (
    task: CheckTask,
    signal: AbortSignal,
    environment = process.env,
    commandArgs = task.args,
    belowNormal = false,
  ) => {
    signal.throwIfAborted();
    const { key, cachePath, units, reused } = await selection(task, plan.paths);
    if (units) {
      console.log(
        `[unit] 执行 ${units.run.length} 个文件，复用 ${units.reused.length} 个文件。`,
      );
      if (!reused) commandArgs = ["test:all", ...units.run];
    }
    const entry: (typeof manifest.tasks)[number] = {
      id: task.id,
      reason: task.reason,
      status: "running",
      key,
      durationMs: 0,
      startedAt: new Date().toISOString(),
      command: task.command,
      args: commandArgs,
      units: units && { run: units.run, reused: units.reused },
    };
    manifest.tasks.push(entry);
    await save();
    const started = Date.now();
    // Live browser/database state is verified on every invocation. Static
    // evidence can be reused; release manages its own artifact identity.
    if (reused) {
      entry.status = "reused";
      console.log(`[reuse] ${task.id}: ${task.reason}`);
    } else {
      console.log(`[run] ${task.id}: ${task.reason}`);
      try {
        await run(
          task.command,
          commandArgs,
          task.kind === "browser"
            ? {
                ...environment,
                ...(environment.MEDOTA2_FIXTURE_BROWSER_BATCH === "1"
                  ? {
                      MEDOTA2_ARTIFACT_ROOT: resolve(
                        environment.MEDOTA2_ARTIFACT_ROOT!,
                        task.id,
                      ),
                    }
                  : {}),
                MEDOTA2_CHECK_FAILURE_FILE: resolve(
                  dirname(evidence),
                  `${task.id}.failures.json`,
                ),
              }
            : process.env,
          resolve(dirname(evidence), `${task.id}.log`),
          signal,
          belowNormal,
        );
      } catch (error) {
        entry.status = signal.aborted ? "cancelled" : "failed";
        if (units) await units.record("failed");
        entry.error = error instanceof Error ? error.message : String(error);
        entry.failedCases =
          (await readJson<FailedCase[]>(
            resolve(dirname(evidence), `${task.id}.failures.json`),
          )) ?? undefined;
        console.error(
          `[retry] pnpm check --retry-failed ${JSON.stringify(evidence)}`,
        );
        console.error(
          `[evidence] ${resolve(dirname(evidence), `${task.id}.log`)}`,
        );
        throw error;
      } finally {
        entry.durationMs = Date.now() - started;
        await save();
      }
      if ((await taskKey(task)).key !== key) {
        entry.status = "stale";
        stale = true;
        console.log(
          `[stale] ${task.id}: 有关输入在检查期间变化，等待稳定后重跑。`,
        );
        throw new Error(
          "Check inputs changed; stop and replan before further checks.",
        );
      } else {
        entry.status = "passed";
        if (units) await units.record("passed");
        else if (task.kind === "static")
          await writeJson(cachePath, {
            schemaVersion: 1,
            status: "passed",
            key,
            checkedAt: new Date().toISOString(),
          });
      }
    }
    await save();
  };
  try {
    console.log(plan.summary);
    await save();
    if (options.lane === "browser" && plan.tasks.length) {
      let commands: Map<string, string[]> | undefined;
      const warm = plan.tasks.map((task) =>
        task.args.find((arg) => arg.startsWith("--warm-scopes=")),
      );
      // An unscoped task needs the complete warmup, even in a mixed batch.
      const scopes = warm.every((value) => value !== undefined)
        ? warm.flatMap((value) =>
            value.slice("--warm-scopes=".length).split(","),
          )
        : undefined;
      await withBrowserBatch(
        async (env, signal) => {
          for (const task of plan.tasks) {
            await validateCompleted();
            if (stale)
              throw new Error("Check inputs changed during browser batch.");
            await executeTask(task, signal, env, commands?.get(task.id));
          }
          // Validate while the fixture lease is held, before its passing receipt.
          await validateCompleted();
          if (stale)
            throw new Error("Check inputs changed during browser batch.");
        },
        cancellation.signal,
        scopes,
        {
          measure: checkPhaseTimer(resolve(dirname(evidence), "phases.jsonl")),
          prepare: async (env, signal) => {
            if (options.shard)
              commands = await prepareBrowserShards(
                plan.tasks,
                options.shard,
                env,
                dirname(evidence),
                signal,
              );
          },
        },
      );
    } else {
      const stages = checkStages(
        plan.tasks,
        !process.env.CI && !options.publication && !retryReceipt,
      );
      for (const chains of stages) {
        cancellation.signal.throwIfAborted();
        await validateCompleted();
        if (stale)
          throw new Error(
            "Check inputs changed; stop and replan before further checks.",
          );
        const group = new AbortController();
        const signal = AbortSignal.any([cancellation.signal, group.signal]);
        let failure: unknown;
        const outcomes = await Promise.allSettled(
          chains.map(async (chain) => {
            try {
              for (const [index, task] of chain.entries()) {
                signal.throwIfAborted();
                // The enclosing stage just validated the first task in each chain.
                if (index > 0) await validateCompleted();
                if (stale)
                  throw new Error("Check inputs changed during a task chain.");
                signal.throwIfAborted();
                await executeTask(
                  task,
                  signal,
                  process.env,
                  task.args,
                  chains.length > 1 && task.kind === "build",
                );
              }
            } catch (error) {
              if (!group.signal.aborted) {
                failure = error;
                group.abort(error);
              }
              throw error;
            }
          }),
        );
        if (group.signal.aborted) throw failure;
        for (const outcome of outcomes)
          if (outcome.status === "rejected") throw outcome.reason;
      }
    }
    await validateCompleted();
    manifest.status = stale ? "stale" : "passed";
    console.log(`${manifest.status}: ${evidence}`);
    return !stale;
  } catch (error) {
    manifest.status = stale ? "stale" : interrupted ? "interrupted" : "failed";
    manifest.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    try {
      save({
        ...manifest,
        finishedAt: new Date().toISOString(),
      });
    } finally {
      persistInterruption = undefined;
      await release();
    }
  }
}

async function main(): Promise<void> {
  if (direct) {
    await run(
      "pnpm",
      ["test:all", ...args],
      process.env,
      undefined,
      cancellation.signal,
    );
    return;
  }
  if (options.retryFailed)
    retryReceipt = validateFailedCheck(await readJson(options.retryFailed));
  for (;;) {
    const previous = options.watch ? await watchKey() : "";
    let failed = false;
    const passed = await check().catch((error) => {
      if (!options.watch) throw error;
      console.error(error instanceof Error ? error.message : error);
      failed = true;
      return false;
    });
    if (!options.watch || options.plan || options.json || interrupted) {
      if (!passed) process.exitCode = 2;
      return;
    }
    while (
      !interrupted &&
      (passed || failed) &&
      previous === (await watchKey())
    )
      await delay(750);
    if (interrupted) return;
    await delay(350);
  }
}
async function watchKey(): Promise<string> {
  const plan = selectedPlan();
  return fingerprint([
    ...plan.paths,
    ...plan.tasks.flatMap((task) => task.inputs),
  ]);
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
