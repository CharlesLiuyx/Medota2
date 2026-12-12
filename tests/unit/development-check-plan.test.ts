import { unitKeys } from "@/development/check-units";
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createPlan,
  executionPlan,
  parseArguments,
  type CheckPlan,
} from "../../scripts/development/check-plan.mjs";

function task(plan: CheckPlan, id: string) {
  const found = plan.tasks.find((item) => item.id === id);
  if (!found) throw new Error(`${plan.paths.join(", ")}: missing ${id} task`);
  return found;
}

function ids(plan: CheckPlan) {
  return plan.tasks.map((item) => item.id);
}

describe("checks selected by risk", () => {
  it("does nothing for an empty diff and checks documentation without product setup", () => {
    expect(createPlan([])).toMatchObject({
      tasks: [],
      browser: false,
      database: false,
    });
    const docs = createPlan([
      "README.md",
      "docs/architecture/project-atlas.html",
      ".agents/skills/medota2-handoff/SKILL.md",
    ]);
    expect(ids(docs)).toEqual(["format", "docs"]);
    expect(ids(createPlan(["scripts/documentation/check.mjs"]))).toContain(
      "docs-tests",
    );
  });

  it("tests development tools through their own contracts", () => {
    for (const [path, test] of [
      ["scripts/development/sync.mjs", "development-sync"],
      ["src/workers/push.ts", "publication"],
      ["src/workers/run-check.ts", "development-check-runner"],
      [".github/workflows/verify.yml", "ci-promotion"],
      ["scripts/development/doctor.mjs", "toolchain"],
      [".github/workflows/maintenance.yml", "toolchain"],
    ]) {
      const plan = createPlan([path]);
      expect(task(plan, "unit").args, path).toContain(
        `tests/unit/${test}.test.ts`,
      );
      expect(
        plan.tasks.every((t) => t.kind === "static"),
        path,
      ).toBe(true);
    }
  });

  it("keeps presentation and calculations local and compiles styles", () => {
    const plan = createPlan([
      "src/components/hero-card.tsx",
      "src/i18n/en.json",
      "src/domain/hero-build.ts",
    ]);
    expect(task(plan, "unit").args).toContain(
      "tests/unit/hero-levels.test.tsx",
    );
    expect(plan.tasks.every((t) => t.kind === "static")).toBe(true);
    const styles = createPlan(["src/app/globals.css"]);
    expect(ids(styles)).toContain("build");
    expect(styles.browser).toBe(false);
  });

  it("retains persistence checks and escalates migrations or identity changes to full contracts", () => {
    for (const path of [
      "src/presentation/hero-stats.ts",
      "src/server/repositories/items.ts",
    ]) {
      expect(ids(createPlan([path])), path).toContain("database");
    }
    for (const path of [
      "drizzle/new.sql",
      "src/server/environment/data-stack-lifecycle.ts",
    ]) {
      expect(
        ids(createPlan([path, "src/components/hero-card.tsx"])),
        path,
      ).toContain("database-contract");
    }
  });

  it("checks the app and invalidates evidence on a standalone runtime upgrade", () => {
    const plan = createPlan([".nvmrc"]);
    for (const id of ["types", "unit", "database", "e2e", "build"]) {
      expect(task(plan, id).inputs).toContain(".nvmrc");
    }
  });

  it("limits shared entry changes to desktop smoke coverage", () => {
    for (const path of ["src/app/layout.tsx", "package.json"]) {
      const plan = createPlan([path]);
      expect(ids(executionPlan(plan, { lane: "browser" })), path).toEqual([
        "e2e",
      ]);
      const { args } = task(plan, "e2e");
      expect(
        args.slice(args.indexOf("--grep"), args.indexOf("--grep") + 2),
      ).toEqual(["--grep", "@smoke"]);
      expect(args.filter((arg) => arg.startsWith("--project="))).toEqual([
        "--project=desktop-chromium",
      ]);
    }
  });

  it("runs a changed spec directly without narrowing it to smoke cases", () => {
    for (const [id, file] of [
      ["journeys", "tests/journeys/catalog-views.spec.ts"],
      ["e2e", "tests/e2e/heroes.spec.ts"],
    ]) {
      const { args } = task(createPlan([file]), id);
      expect(args).toContain(file);
      expect(args).not.toContain("--grep");
    }
    expect(
      task(createPlan(["tests/integration/deleted.test.ts"]), "database").args,
    ).toEqual(["test:integration"]);
  });

  it("reserves screenshots, journeys and performance measurements for explicit diagnosis", () => {
    const snapshot =
      "tests/e2e/visual.spec.ts-snapshots/heroes-catalog-desktop-chromium-darwin.png";
    expect(createPlan([snapshot]).browser).toBe(false);
    const paths = [
      "src/importers/dota-vpk/hero-adapter.ts",
      "src/components/catalog-header.tsx",
    ];
    const extended = parseArguments(["--extended"]).extended;
    expect(extended).toBe(true);
    expect(
      ids(
        executionPlan(createPlan(paths, { extended }), { lane: "workbench" }),
      ),
    ).toEqual(["journeys"]);
    const defaults = ids(createPlan(paths));
    const diagnosis = ids(createPlan(paths, { extended }));
    for (const id of ["visual", "journeys", "benchmark"]) {
      expect(defaults).not.toContain(id);
      expect(diagnosis).toContain(id);
    }
  });
});

describe("incremental units", () => {
  it("treats every unit filename as an isolated selection even if it matches a product rule", () => {
    const files = readdirSync("tests/unit", {
      recursive: true,
      encoding: "utf8",
    }).filter((file) => /\.test\.tsx?$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const path = "tests/unit/" + file.replaceAll("\\", "/");
      const plan = createPlan([path]);
      expect(task(plan, "unit").args, path).toEqual(["test", path]);
      expect(
        plan.tasks.every((t) => t.kind === "static"),
        path,
      ).toBe(true);
    }
  });

  it("normalizes equivalent paths and rejects paths outside the checkout or option injection", () => {
    const file = "tests/unit/hero-inventory.test.ts";
    const plan = createPlan([file, "./" + file, file.replaceAll("/", "\\")]);
    expect(task(plan, "unit").args).toEqual(["test", file]);
    for (const path of [
      "../" + file,
      "/" + file,
      "C:\\repo\\" + file,
      "./--help",
    ]) {
      expect(() => createPlan([path]), path).toThrow(/workspace-relative/);
    }
  });

  it("unions explicit tests with affected consumers and widens unknown or deleted inputs", () => {
    const test = "tests/unit/item-assets.test.ts";
    const source = "src/domain/hero-build.ts";
    const lane = executionPlan(createPlan([source, test]), { lane: "unit" });
    expect(ids(lane)).toEqual(["unit"]);
    expect(task(lane, "unit").args).toEqual(
      expect.arrayContaining([test, "tests/unit/hero-levels.test.tsx"]),
    );
    for (const input of [
      "tests/unit/removed.test.ts",
      "tests/helpers/vpk-fixture.ts",
      "src/domain/unknown.ts",
    ]) {
      expect(task(createPlan([source, input]), "unit").args, input).toEqual([
        "test",
      ]);
    }
  });

  it("reuses overlapping selections but invalidates transitive imports, declared consumers and shared configuration", async () => {
    const source = "src/components/infinite-list.tsx";
    const consumer = "tests/unit/catalog-table-source.test.ts";
    const mapped = "tests/unit/infinite-list.test.tsx";
    const independent = "tests/unit/ability-filters.test.ts";
    const files = new Map([
      [source, Buffer.from("export const rows = 1")],
      [
        "src/components/wrapper.ts",
        Buffer.from('export * from "./infinite-list"'),
      ],
      [consumer, Buffer.from('import { rows } from "@/components/wrapper"')],
      [mapped, Buffer.from("/* behavioral mapping */")],
      [independent, Buffer.from("/* independent */")],
      ["vitest.config.ts", Buffer.from("config")],
    ]);
    async function keys(path: string, change = path) {
      const unit = task(createPlan([path]), "unit");
      const result = await unitKeys(unit, files, "local", [change]);
      return Object.fromEntries(result.map(({ file, key }) => [file, key]));
    }
    const before = await keys("vitest.config.ts");
    expect(await keys(consumer)).toEqual({ [consumer]: before[consumer] });
    expect(await keys(mapped, source)).toEqual({
      [consumer]: before[consumer],
      [mapped]: before[mapped],
    });
    files.set(source, Buffer.from("export const rows = 2"));
    const after = await keys("vitest.config.ts");
    expect(after[consumer]).not.toBe(before[consumer]);
    expect(after[mapped]).not.toBe(before[mapped]);
    expect(after[independent]).toBe(before[independent]);
    files.set("vitest.config.ts", Buffer.from("new config"));
    expect((await keys("vitest.config.ts"))[independent]).not.toBe(
      after[independent],
    );
    const domain = "src/domain/attributes.ts";
    files.set(domain, Buffer.from("export const value = 1"));
    expect(Object.keys(await keys(domain)).sort()).toEqual(
      Object.keys(before).sort(),
    );
    files.set(
      consumer,
      Buffer.from('import {value} from "@/domain/attributes"'),
    );
    expect(Object.keys(await keys(domain))).toEqual([consumer]);
  });
});

it("partitions core and browser tasks exactly once and validates shard bounds", () => {
  const plan = createPlan(["package.json"]);
  const core = executionPlan(plan, { lane: "core" });
  const browser = executionPlan(plan, { lane: "browser", shard: "2/3" });
  expect([...ids(core), ...ids(browser)].sort()).toEqual(ids(plan).sort());
  expect(task(browser, "e2e").args).toContain("--shard=2/3");
  for (const options of [
    { lane: "unknown" },
    { lane: "core", shard: "1/3" },
    { lane: "browser", shard: "4/3" },
  ]) {
    expect(() => executionPlan(plan, options)).toThrow();
  }
});
