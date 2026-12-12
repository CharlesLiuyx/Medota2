import { createHash } from "node:crypto";
import { posix, resolve } from "node:path";
import {
  createPlan,
  unitSpec,
  type CheckTask,
} from "../../scripts/development/check-plan.mjs";
import { readJson, writeJson } from "./runtime";

type Evidence = { schemaVersion: number; key: string; status: string };
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function hasPassed(path: string, key: string) {
  const evidence = await readJson<Evidence>(path).catch((error) => {
    if (error instanceof SyntaxError) return null;
    throw error;
  });
  return (
    evidence?.schemaVersion === 1 &&
    evidence.key === key &&
    evidence.status === "passed"
  );
}

// Read the same bytes used for the check fingerprint. This supplemental graph
// can widen a reviewed selection, but never removes manual or fallback coverage.
export async function unitKeys(
  task: CheckTask,
  files: ReadonlyMap<string, Buffer>,
  environment: string,
  changes: readonly string[],
) {
  const { preProcessFile } = await import("typescript");
  const tests = [...files.keys()].filter((path) => unitSpec.test(path));
  const filters = task.args.slice(1);
  const unresolved = new Set(task.related);
  const selected = new Set(filters.length || unresolved.size ? filters : tests);
  const changesInSource = new Set(
    changes.filter((path) => path.startsWith("src/")),
  );
  const owned = new Map(tests.map((test) => [test, new Set<string>()]));
  // The planning regression enumerates the test tree rather than importing it.
  const inventoryTest = "tests/unit/development-check-plan.test.ts";
  const digests = new Map<string, string>();
  const common = [environment];
  for (const [path, bytes] of files) {
    const digest = createHash("sha256").update(bytes).digest("hex");
    digests.set(path, digest);
    if (unitSpec.test(path)) continue;
    const targets = path.startsWith("src/")
      ? createPlan([path])
          .tasks.find((candidate) => candidate.id === "unit")
          ?.args.slice(1)
      : undefined;
    if (!targets?.length) common.push(path, digest);
    else {
      // A rename or deletion can invalidate the ownership rule itself.
      common.push(path);
      for (const target of targets) owned.get(target)?.add(path);
    }
  }

  const imports = new Map<string, string[]>();
  function dependencies(path: string) {
    const known = imports.get(path);
    if (known) return known;
    const result: string[] = [];
    const bytes = files.get(path);
    if (bytes && /\.[cm]?[jt]sx?$/.test(path)) {
      const { importedFiles } = preProcessFile(
        bytes.toString("utf8"),
        true,
        true,
      );
      for (const { fileName } of importedFiles) {
        if (!fileName.startsWith("@/") && !fileName.startsWith(".")) continue;
        const stem = fileName.startsWith("@/")
          ? "src/" + fileName.slice(2)
          : posix.join(posix.dirname(path), fileName);
        const resolved = [
          stem,
          stem + ".ts",
          stem + ".tsx",
          stem + "/index.ts",
          stem + "/index.tsx",
        ].find((file) => files.has(file));
        if (resolved) result.push(resolved);
      }
    }
    imports.set(path, result);
    return result;
  }
  for (const [test, inputs] of owned) {
    // Set iteration traverses newly discovered dependencies, including cycles.
    const reachable = new Set([test]);
    for (const path of reachable) {
      for (const dependency of dependencies(path)) reachable.add(dependency);
      if (changesInSource.has(path)) selected.add(test);
      unresolved.delete(path);
      inputs.add(path);
    }
  }
  // A new or dynamically loaded source may have no visible dependency edge.
  // Never turn missing ownership into a silently empty run.
  if (unresolved.size) for (const test of tests) selected.add(test);
  if (!selected.size) throw new Error("没有找到单元测试文件。");
  const base = hash(common);
  return [...selected].sort().map((file) => {
    const inputs = owned.get(file);
    if (!inputs) throw new Error(`计划中的单测不存在：${file}`);
    return {
      file,
      key: hash([
        base,
        file,
        file === inventoryTest ? tests : null,
        [...inputs].sort().map((path) => [path, digests.get(path)]),
      ]),
      // Keep one small, atomically replaced receipt per file and tool environment.
      path: resolve(
        ".medota2/check-cache",
        `unit-${hash([environment, file])}.json`,
      ),
    };
  });
}

export async function selectUnits(
  keys: Awaited<ReturnType<typeof unitKeys>>,
  force: boolean,
) {
  const hits = await Promise.all(
    keys.map(({ path, key }) => !force && hasPassed(path, key)),
  );
  const pending = keys.filter((_, index) => !hits[index]);
  return {
    run: pending.map((item) => item.file),
    reused: keys.filter((_, index) => hits[index]).map((item) => item.file),
    async record(status: "passed" | "failed") {
      const checkedAt = new Date().toISOString();
      await Promise.all(
        pending.map(({ path, key }) =>
          writeJson(path, { schemaVersion: 1, key, status, checkedAt }),
        ),
      );
    },
  };
}
