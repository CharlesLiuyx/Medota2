import { describe, expect, it } from "vitest";
import {
  candidateBase,
  coreLanesForPlan,
  browserShardsForPlan,
  benchmarkFile,
  reusableCandidate,
} from "../../scripts/development/ci-plan.mjs";
import {
  createPlan,
  executionPlan,
} from "../../scripts/development/check-plan.mjs";
const base = "a".repeat(40);
const target = {
  sha: "target",
  base,
  workflowId: 123,
  repository: "owner/repo",
};
const success = {
  head_sha: "target",
  event: "push",
  status: "completed",
  conclusion: "success",
  workflow_id: 123,
  head_repository: { full_name: "owner/repo" },
  head_branch: `codex/publish/${base}/123-deadbeef`,
};
describe("CI promotion evidence", () => {
  it("uses one host for smoke or one spec, scaling only extended workflows", () => {
    for (const file of ["src/app/layout.tsx", "tests/e2e/visual.spec.ts"]) {
      expect(browserShardsForPlan(createPlan([file])), file).toEqual([1]);
    }
    const hosts = (profile: string) =>
      browserShardsForPlan(
        createPlan([benchmarkFile(profile)], { extended: true }),
      ).length;
    expect(hosts("map")).toBe(1);
    expect(hosts("hero-build")).toBeLessThan(hosts("full"));
    expect(hosts("full")).toBe(6);
    expect(() => benchmarkFile("arbitrary")).toThrow("Unknown CI benchmark");
  });
  it("schedules each selected core check once without empty lanes", () => {
    expect(coreLanesForPlan(createPlan([]))).toEqual([]);
    const docs = createPlan(["docs/current.md"]);
    expect(coreLanesForPlan(docs)).toEqual(["static"]);
    expect(browserShardsForPlan(docs)).toEqual([]);
    const plan = createPlan([benchmarkFile("full")], { extended: true });
    const lanes = coreLanesForPlan(plan);
    expect(lanes).toEqual(["static", "runtime"]);
    const tasks = lanes.flatMap((lane) => executionPlan(plan, { lane }).tasks);
    expect(tasks.map((task) => task.id).sort()).toEqual(
      executionPlan(plan, { lane: "core" })
        .tasks.map((task) => task.id)
        .sort(),
    );
    expect(executionPlan(plan, { lane: "static" }).database).toBe(false);
  });
  it("binds candidate base, SHA, repository and workflow", () => {
    expect(reusableCandidate(success, target)).toBe(true);
    expect(candidateBase(success.head_branch)).toBe(base);
    expect(candidateBase("codex/publish/HEAD/123-deadbeef")).toBeUndefined();
    for (const change of [
      { head_sha: "other" },
      { head_branch: "main" },
      { head_branch: `codex/publish/${"b".repeat(40)}/123-deadbeef` },
      { event: "pull_request" },
      { event: "workflow_dispatch" },
      { status: "in_progress" },
      { conclusion: "failure" },
      { conclusion: "cancelled" },
      { conclusion: "skipped" },
      { workflow_id: 456 },
      { head_repository: { full_name: "fork/repo" } },
    ])
      expect(reusableCandidate({ ...success, ...change }, target)).toBe(false);
  });
});
