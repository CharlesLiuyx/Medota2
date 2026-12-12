import { deploymentStage, publishesOnImport } from "@/domain/environment";
import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  chooseStgDataSource,
  stgEnvironment,
  stgNodeOptions,
} from "@/development/stg";

const state = vi.hoisted(() => ({ active: null as unknown }));
vi.mock("@/config/data-sync-state", async (original) => ({
  ...(await original<typeof import("@/config/data-sync-state")>()),
  readActiveSnapshot: () => state.active,
}));
afterEach(() => {
  state.active = null;
  vi.unstubAllEnvs();
});

describe("stg data", () => {
  it("binds lanes to verified data profiles", () => {
    expect(deploymentStage("production", "prd")).toBe("prd");
    expect(deploymentStage("local-review", "stg")).toBe("stg");
    expect(() => deploymentStage("local-review", "prd")).toThrow();
    expect(() => deploymentStage("production", "stg")).toThrow();
    expect(() => deploymentStage("development", "pre")).toThrow();
    expect(publishesOnImport("production")).toBe(false);
    expect(publishesOnImport("test")).toBe(false);
    expect(publishesOnImport("local-review")).toBe(true);
  });
  it("bounds a real Node heap and preserves explicit budgets and other flags", () => {
    const options = stgNodeOptions("--no-warnings");
    const limit = Number(
      execFileSync(
        process.execPath,
        [
          "-e",
          "console.log(require('node:v8').getHeapStatistics().heap_size_limit)",
        ],
        { env: { ...process.env, NODE_OPTIONS: options }, encoding: "utf8" },
      ),
    );
    expect(limit).toBeGreaterThan(4 * 1024 ** 3);
    expect(limit).toBeLessThan(4.2 * 1024 ** 3);
    expect(options).toContain("--no-warnings");
    for (const configured of [
      "--max-old-space-size=2048",
      "--max_old_space_size=3072",
      '"--max-old-space-size=2048"',
      "--max-old-space-size 2048",
    ])
      expect(stgNodeOptions(configured)).toBe(configured);
  });
  it("restored workspaces receive their map collection while explicit local inputs remain visible to export and status", () => {
    state.active = {
      lease: { environment: "local-review", stateDirectory: "candidate" },
      sourceRoot: "sources",
      mapRoot: null,
      mapCollectionPath: "restored/versions.json",
    };
    vi.stubEnv("DOTA_MAP_COLLECTION_PATH", undefined);
    vi.stubEnv("DOTA_MAP_DATA_PATH", undefined);
    expect(stgEnvironment("local-review").DOTA_MAP_COLLECTION_PATH).toBe(
      "restored/versions.json",
    );
    vi.stubEnv("DOTA_MAP_COLLECTION_PATH", "local/versions.json");
    expect(stgEnvironment("local-review").DOTA_MAP_COLLECTION_PATH).toBe(
      "local/versions.json",
    );
    state.active = {
      ...(state.active as object),
      mapInputsAtApply: { collectionPath: "local/versions.json", dataPath: "" },
    };
    expect(stgEnvironment("local-review").DOTA_MAP_COLLECTION_PATH).toBe(
      "restored/versions.json",
    );
    vi.stubEnv("DOTA_MAP_COLLECTION_PATH", "local/new-versions.json");
    expect(stgEnvironment("local-review").DOTA_MAP_COLLECTION_PATH).toBe(
      "local/new-versions.json",
    );
    vi.stubEnv("DOTA_MAP_COLLECTION_PATH", undefined);
    vi.stubEnv("DOTA_MAP_DATA_PATH", "legacy-local");
    expect(stgEnvironment("local-review")).toMatchObject({
      DOTA_MAP_COLLECTION_PATH: "",
      DOTA_MAP_DATA_PATH: "legacy-local",
    });
  });
  it("reuses an existing real snapshot instead of replacing the page with fixtures", () => {
    expect(chooseStgDataSource(undefined, true)).toBe("local-review");
    expect(chooseStgDataSource("auto", true)).toBe("local-review");
    expect(chooseStgDataSource(undefined, false)).toBe("development");
  });
  it("respects an explicit data source and rejects misspelled configuration", () => {
    expect(chooseStgDataSource("sample", true)).toBe("development");
    expect(chooseStgDataSource("game", false)).toBe("local-review");
    expect(() => chooseStgDataSource("local-reveiw", true)).toThrow(
      "MEDOTA2_WORKBENCH_DATA",
    );
  });
});
