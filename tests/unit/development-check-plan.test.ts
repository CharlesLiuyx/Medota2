import { unitKeys } from "@/development/check-units";
import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPlan,
  executionPlan,
  parseArguments,
  warmRoutesForScopes,
} from "../../scripts/development/check-plan.mjs";

const hiddenFiles = vi.hoisted(() => new Set<string>());
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync: (path: string) =>
      !hiddenFiles.has(path) && actual.existsSync(path),
  };
});
afterEach(() => hiddenFiles.clear());

// Plan once per change set. Missing tasks must fail even for negative assertions.
function scope(...paths: string[]) {
  const plan = createPlan(paths);
  const context = paths.join(", ");
  function task(id: string) {
    const found = plan.tasks.find((task) => task.id === id);
    if (!found) throw new Error(`${context}: missing ${id} task`);
    return found;
  }
  function journeys(included: string[], excluded: string[] = []) {
    const { args } = task("journeys");
    const index = args.indexOf("--grep");
    const pattern = index < 0 ? null : new RegExp(args[index + 1]);
    const selected = (title: string) =>
      expect(
        !pattern ||
          pattern.test(
            `desktop-chromium tests/journeys/example.spec.ts ${title}`,
          ),
        `${context} → ${title}`,
      );
    for (const title of included) selected(title).toBe(true);
    for (const title of excluded) selected(title).toBe(false);
  }
  function coversUnit(file: string) {
    const { args } = task("unit");
    if (args.length === 1) expect(args, context).toEqual(["test"]);
    else expect(args, context).toContain(file);
  }
  return {
    browser: plan.browser,
    database: plan.database,
    ids: plan.tasks.map((task) => task.id),
    task,
    journeys,
    coversUnit,
  };
}

describe("static checks and fallback when a dependency disappears", () => {
  it("checks docs, atlas and skills without product setup", () => {
    for (const paths of [
      ["README.md", "docs/current.md"],
      [
        "docs/architecture/project-atlas.html",
        ".agents/skills/medota2-handoff/SKILL.md",
      ],
    ]) {
      const plan = scope(...paths);
      expect(plan, paths.join(", ")).toMatchObject({
        browser: false,
        database: false,
        ids: ["format", "docs"],
      });
      expect(plan.task("format").args).toEqual(expect.arrayContaining(paths));
      expect(plan.task("docs").inputs).toEqual(
        expect.arrayContaining([
          ".agents/skills",
          "dev-data.lock.json",
          "tests/unit",
        ]),
      );
    }
  });

  it("checks the documentation tooling with its own tests", () => {
    expect(scope("scripts/documentation/check.mjs")).toMatchObject({
      browser: false,
      database: false,
      ids: ["format", "lint", "docs", "docs-tests"],
    });
  });

  it("keeps the planner local only while its boundary tests exist", () => {
    const source = "scripts/development/check-plan.mjs";
    const test = "tests/unit/development-check-plan.test.ts";
    const plan = scope(source, test);
    expect(plan).toMatchObject({ browser: false, database: false });
    for (const input of [source, "scripts/documentation/inputs.mjs"]) {
      const unit = scope(input).task("unit");
      expect(unit.args).toEqual(
        expect.arrayContaining([
          test,
          "tests/unit/check-retry.test.ts",
          "tests/unit/ci-promotion.test.ts",
          "tests/unit/development-cancellation.test.ts",
          "tests/unit/publication.test.ts",
          "tests/unit/development-check-runner.test.ts",
        ]),
      );
    }
    expect(scope("tsconfig.check.json").ids).toEqual([
      "format",
      "docs",
      "types",
    ]);
    expect(plan.ids).not.toContain("build");
    hiddenFiles.add(test);
    expect(scope(source).ids).toContain("build");
  });

  it("exercises Git handoff separately from database application", () => {
    const path = "scripts/development/sync.mjs";
    const test = "tests/unit/development-sync.test.ts";
    const plan = scope(path);
    expect(plan.task("unit").args).toEqual(["test", test]);
    expect(plan).toMatchObject({ browser: false, database: false });
    expect(scope(path, "src/development/data-sync/restore.ts").database).toBe(
      true,
    );
    hiddenFiles.add(test);
    expect(scope(path).browser).toBe(true);
  });

  it("limits publication orchestration to fault tests, widening for exporter and unknown code", () => {
    const push = "src/workers/push.ts";
    const test = "tests/unit/publication.test.ts";
    const plan = scope(push, "src/development/publication/candidate.ts");
    expect(plan.ids).toEqual(["format", "lint", "docs", "types", "unit"]);
    expect(plan.task("unit").args).toContain(test);
    for (const path of [
      "src/development/data-sync/publish.ts",
      "src/development/publication/future.ts",
    ])
      expect(scope(path).browser, path).toBe(true);
    hiddenFiles.add(test);
    expect(scope(push).browser).toBe(true);
  });

  const label = "src/components/ui/dataset-badge.tsx";
  const test = "tests/unit/dataset-badge.test.tsx";
  const translation = "src/i18n/en.json";
  it("checks reviewed labels and translations locally until shared code changes", () => {
    const plan = scope(
      label,
      translation,
      test,
      "docs/specs/semantic-game-ui.md",
    );
    expect(plan).toMatchObject({
      browser: false,
      database: false,
      ids: ["format", "lint", "docs", "types", "unit"],
    });
    expect(plan.task("unit").args).toEqual([
      "test",
      test,
      "tests/unit/i18n.test.ts",
      "tests/unit/i18n-resources.test.ts",
    ]);
    for (const path of [
      "src/components/ui/new-widget.tsx",
      "src/app/layout.tsx",
      "src/i18n/new-runtime.ts",
    ])
      expect(scope(label, translation, path).browser, path).toBe(true);
  });

  it("widens a label edit if the component or its test is missing", () => {
    for (const path of [label, test]) {
      hiddenFiles.add(path);
      expect(scope(label).browser, path).toBe(true);
      hiddenFiles.delete(path);
    }
  });

  it("distinguishes translation resources from language routing and rendering", () => {
    expect(scope(translation).browser).toBe(false);
    for (const path of [
      "src/i18n/provider.tsx",
      "src/i18n/locale.ts",
      "src/proxy.ts",
    ])
      scope(path).journeys([
        "heroes global language persists across catalogs, details, history and reload",
        "heroes global locale covers deep pages and preserves map state",
      ]);
  });
});

describe("catalog pages and their consumers", () => {
  it("checks hero build calculations and adds persistence checks for stats", () => {
    const plan = scope("src/domain/hero-build.ts");
    expect(plan.task("unit").args).toContain("tests/unit/hero-levels.test.tsx");
    for (const id of ["database", "database-contract", "benchmark", "build"])
      expect(plan.ids).not.toContain(id);
    plan.journeys(
      ["heroes: build", "abilities: levels", "heroes and abilities: tooltips"],
      ["map: route", "heroes releases: version"],
    );
    expect(scope("src/presentation/hero-stats.ts").ids).toContain("database");
  });

  it("keeps a hero card edit on hero and tooltip journeys with one retry", () => {
    const plan = scope("src/components/hero-card.tsx");
    plan.journeys(
      [
        "heroes: query, filter and open a detail",
        "heroes and abilities: readable tooltips and mobile layout",
      ],
      [
        "heroes global locale covers deep pages and preserves map state",
        "heroes changes: shared dropdowns submit and restore comparison filters",
        "abilities: query, filter and open a detail",
      ],
    );
    expect(plan.task("journeys").args).toContain("--retries=1");
    for (const id of ["build", "database", "benchmark"])
      expect(plan.ids).not.toContain(id);
  });

  it("checks all callers when a shared component is removed or renamed", () => {
    const plan = scope(
      "src/components/ui/deleted-panel.tsx",
      "src/components/panel.tsx",
    );
    plan.journeys([
      "heroes: query",
      "abilities: query",
      "units: search",
      "items: search",
      "heroes releases: version navigation",
      "heroes global language persists across catalogs",
    ]);
    expect(plan.task("unit").args).toContain("tests/unit/map-viewer.test.tsx");
  });

  it("checks item consumers and widens mixed or missing ownership", () => {
    const source = "src/domain/items.ts";
    const plan = scope(source);
    plan.journeys([
      "items: browse",
      "heroes: inventory",
      "attributes: values",
      "abilities, units, items names: translation",
      "heroes changes: recipe price",
      "map: ward vision",
    ]);
    expect(plan.ids).toContain("database");
    expect(scope(source, "src/domain/new-module.ts").task("unit").args).toEqual(
      ["test"],
    );
    for (const path of ["tests/unit/item-adapter.test.ts", source]) {
      hiddenFiles.add(path);
      expect(scope(source).task("unit").args, path).toEqual(["test"]);
      hiddenFiles.delete(path);
    }
  });

  it("checks reviewed item images with item and release consumers", () => {
    for (const path of [
      "src/importers/valve-assets/item-supplements.ts",
      "src/importers/valve-assets/item-assets.ts",
      "src/workers/import-item-assets.ts",
    ]) {
      const plan = scope(path);
      expect(plan.task("unit").args, path).toContain(
        "tests/unit/item-assets.test.ts",
      );
      expect(plan.ids, path).toContain("database");
      plan.journeys([
        "items: image binding",
        "heroes releases: change version",
      ]);
    }
  });

  it("checks the unit repository with its source, assets and browser journey", () => {
    const plan = scope("src/server/repositories/units.ts");
    expect(plan.task("unit").args).toEqual(
      expect.arrayContaining([
        "tests/unit/unit-source.test.ts",
        "tests/unit/unit-assets.test.ts",
      ]),
    );
    plan.journeys(
      ["units: search, clear, filter, open detail and follow ability"],
      ["heroes: query, filter and open a detail"],
    );
    expect(plan.ids).toContain("database");
  });

  it("covers the inventory adapter and upgrade projections with numeric and browser tests", () => {
    for (const path of [
      "src/components/hero-inventory.tsx",
      "src/importers/dota-vpk/inventory-adapter.ts",
      "src/presentation/ability-upgrades.ts",
    ]) {
      const plan = scope(path);
      plan.coversUnit("tests/unit/hero-inventory.test.ts");
      plan.journeys(["heroes: inventory equipment and consumed states"]);
    }
  });

  it("checks hero status calculations and navigation from provider to API and picker", () => {
    for (const path of [
      "src/domain/hero-status-catalog.ts",
      "src/importers/dota-vpk/hero-status-adapter.ts",
      "src/server/services/hero-status-catalog.ts",
      "src/app/api/catalog/hero-statuses/route.ts",
      "src/components/hero-status-picker.tsx",
    ]) {
      const plan = scope(path);
      plan.coversUnit("tests/unit/hero-status-catalog.test.ts");
      expect(plan.task("journeys").args.join(" "), path).toContain("heroes");
    }
  });

  it("checks research, hero projections and shared geometry", () => {
    for (const path of [
      "src/domain/research/timeline.ts",
      "src/domain/attribute-rules.ts",
      "src/data/patch-notes/7.42.manifest.json",
      "src/data/patch-notes/7.42a.manifest.json",
      "src/app/research/page.tsx",
      "src/app/research/research.tsx",
      "src/domain/hero-stats.ts",
      "src/domain/map/routing.ts",
    ]) {
      const plan = scope(path);
      expect(plan.task("unit").args, path).toContain(
        "tests/unit/strategy-research.test.ts",
      );
      if (path.startsWith("src/app/research/"))
        expect(plan.task("unit").args, path).toContain(
          "tests/unit/i18n-resources.test.ts",
        );
      if (!path.includes("/map/"))
        plan.journeys(["heroes: compare study branches"]);
    }
  });

  it("routes label evidence and item parameters to their attribute consumers", () => {
    for (const path of [
      "src/data/attribute-parameters/supplement.v1.json",
      "src/data/attribute-parameters/unresolved.v1.json",
      "src/data/attribute-parameters/contextual-labels.tsv",
      "src/data/attribute-parameters/field-labels.v1.json",
      "src/data/attribute-parameters/field-bindings.v1.json",
      "src/data/attribute-parameters/field-labels.tsv",
    ]) {
      const plan = scope(path);
      plan.journeys(["attributes: pinned parameter names"]);
      expect(plan.ids, path).toContain("unit");
    }
    scope("src/data/item-parameters/supplement.v1.json").journeys([
      "items: reviewed parameter labels",
      "attributes: item parameter details",
    ]);
  });

  it("checks attribute navigation for routes and value mappings", () => {
    for (const path of [
      "src/app/attributes/page.tsx",
      "src/importers/dota-vpk/item-adapter.ts",
      "src/domain/attributes.ts",
    ])
      scope(path).journeys(["attributes: links and versioned mechanics"]);
  });
});

describe("shared UI and browser resources", () => {
  it("checks retry behavior and the recovery journey for availability UI", () => {
    const plan = scope("src/components/data-unavailable.tsx");
    expect(plan.task("unit").args).toContain(
      "tests/unit/changes-availability.test.tsx",
    );
    plan.journeys(["heroes changes: recovery"]);
  });

  it("checks workbench visibility and refresh behavior", () => {
    expect(
      scope("src/components/development-workbench.tsx").task("unit").args,
    ).toContain("tests/unit/development-workbench.test.tsx");
  });

  it("checks nested cards for shared entities and tooltips", () => {
    for (const path of [
      "src/components/ui/hover-tooltip.tsx",
      "src/components/attribute-link.tsx",
      "src/presentation/entity-preview.ts",
    ])
      scope(path).coversUnit("tests/unit/hover-tooltip.test.tsx");
  });

  it("checks change tables when ranking or references change", () => {
    for (const path of [
      "src/components/entity-reference.tsx",
      "src/presentation/change-impact.ts",
      "src/presentation/change-notes.ts",
      "src/presentation/entity-preview.ts",
    ])
      scope(path).journeys(["heroes changes: compact entity tables"]);
    expect(
      scope("src/components/changes-table.tsx").task("unit").args,
    ).toContain("tests/unit/infinite-list.test.tsx");
  });

  it("checks merged rows and frozen headings for shared table edits", () => {
    for (const path of [
      "src/components/ui/data-table.tsx",
      "src/components/ui/grouped-table.tsx",
      "src/components/ui/table-sticky-cells.ts",
      "src/components/ui/table-cell-spans.ts",
    ]) {
      const plan = scope(path);
      expect(plan.task("unit").args, path).toContain(
        "tests/unit/grouped-table.test.tsx",
      );
      plan.journeys(["heroes changes: sticky merged items"]);
    }
    for (const path of [
      "src/components/ui/grouped-table.tsx",
      "src/components/ui/table-frozen-columns.ts",
    ])
      scope(path).journeys([
        "heroes: role subcolumns expand saved preferences, fill zeros and sort numerically",
      ]);
  });

  it("covers every catalog for column menus and compiles their styles", () => {
    for (const path of [
      "src/components/catalog-table-header.tsx",
      "src/components/catalog-table-header.module.css",
    ]) {
      const plan = scope(path);
      expect(plan.task("unit").args, path).toContain(
        "tests/unit/grouped-table.test.tsx",
      );
      plan.journeys(
        ["heroes", "abilities", "units", "items"].map(
          (kind) =>
            `${kind}: sorting and frozen headers stay aligned on mobile`,
        ),
      );
      expect(plan.ids.includes("build"), path).toBe(path.endsWith(".css"));
    }
  });

  it("compiles global style changes and removed CSS modules", () => {
    for (const path of [
      "src/app/globals.css",
      "src/components/deleted.module.css",
    ])
      expect(scope(path).ids, path).toContain("build");
  });

  it("covers every resource consumer for shared cache and scheduling changes", () => {
    for (const path of [
      "src/browser/resources.ts",
      "src/browser/persistent-resources.ts",
      "src/lib/resource-cache.ts",
      "src/server/services/resource-scope.ts",
    ]) {
      const plan = scope(path);
      plan.journeys([
        "heroes: columns",
        "abilities: views",
        "units: views",
        "items: views",
        "attributes: query",
        "map: deferred scene",
        "heroes changes: evidence",
      ]);
      if (path === "src/browser/resources.ts")
        expect(plan.task("e2e").args).toContain(
          "tests/e2e/local-catalog.spec.ts",
        );
    }
    scope("src/app/api/map/vision/route.ts").journeys(["map: deferred scene"]);
  });
});

describe("map and catalog boundaries", () => {
  it("checks map algorithms without catalog work and opens a browser only for UI", () => {
    for (const path of [
      "src/domain/map/routing.ts",
      "src/components/map/map-viewer.tsx",
      "src/server/map/packages.ts",
      "src/importers/dota-map/native.ts",
    ]) {
      const plan = scope(path);
      const unit = plan.task("unit").args;
      expect(unit, path).toContain("tests/unit/map-routing.test.ts");
      expect(unit, path).toContain("tests/unit/map-viewer.test.tsx");
      expect(unit, path).not.toContain("tests/unit/hero-adapter.test.ts");
      expect(plan.browser, path).toBe(
        path === "src/components/map/map-viewer.tsx",
      );
      expect(plan.ids, path).not.toContain("database");
      expect(plan.ids, path).not.toContain("benchmark");
    }
  });

  it("widens map checks for metadata reads or unrecognized shared code", () => {
    for (const paths of [
      ["src/server/map/store.ts"],
      ["src/domain/map/routing.ts", "src/lib/renamed-helper.ts"],
    ]) {
      const plan = scope(...paths);
      expect(plan.ids, paths.join(", ")).toContain("database");
      expect(plan.task("unit").args, paths.join(", ")).toEqual(["test"]);
    }
    expect(
      scope("src/domain/map/removed.ts", "src/domain/map/new.ts").task("unit")
        .args,
    ).toContain("tests/unit/map-routing.test.ts");
  });

  it("warms the map and checks vision lifecycle without database tests", () => {
    for (const path of [
      "src/components/map/vision-panel.tsx",
      "src/components/map/vision.worker.ts",
      "src/server/map/vision.ts",
    ]) {
      const plan = scope(path);
      expect(plan.task("unit").args, path).toEqual(
        expect.arrayContaining([
          "tests/unit/map-vision-client.test.ts",
          "tests/unit/map-vision-panel.test.tsx",
        ]),
      );
      expect(plan.task("journeys").args.join(" "), path).toContain("map:");
      expect(plan.ids, path).not.toContain("database");
    }
    expect(warmRoutesForScopes(["map"])).toContain("map");
  });

  it("checks map presets and minimap assets with their import tests", () => {
    for (const path of [
      "src/server/map/vision-presets.ts",
      "src/importers/valve-assets/hero-minimap-assets.ts",
      "src/app/map/hero-icons/[key]/route.ts",
    ]) {
      const plan = scope(path);
      plan.coversUnit("tests/unit/hero-minimap-assets.test.ts");
      expect(plan.task("journeys").args.join(" "), path).toContain("map:");
    }
  });
});

const projects = ["--project=desktop-chromium", "--project=mobile-chromium"];
const visualSpec = "tests/e2e/visual.spec.ts";

describe("runtime, database and browser selection", () => {
  it("checks parser answers, persistence and measurements for engine changes", () => {
    const { ids } = scope("src/importers/dota-vpk/hero-adapter.ts");
    expect(ids).toEqual(
      expect.arrayContaining(["unit", "journeys", "database", "benchmark"]),
    );
    expect(ids).not.toContain("build");
  });

  it("checks full contracts for migrations and database lifecycle changes", () => {
    for (const path of [
      "drizzle/new.sql",
      "src/server/environment/data-stack-lifecycle.ts",
    ])
      expect(scope(path).ids, path).toContain("database-contract");
  });

  it("builds and tests the runtime when resource management or dependencies change", () => {
    const runtime = ["types", "unit", "journeys", "build"];
    for (const path of [
      "pnpm-lock.yaml",
      "src/development/docker-resources.ts",
      "src/development/workbench-clients.ts",
      "src/development/test-environment.ts",
      "src/workers/dev.ts",
      "src/workers/run-shared-tests.ts",
      "src/workers/data-sync.ts",
      "src/workers/storage-clean.ts",
      "src/development/storage-audit.ts",
      "src/development/data-sync/storage.ts",
      "src/development/data-sync/restore.ts",
    ])
      expect(scope(path).ids, path).toEqual(expect.arrayContaining(runtime));
    expect(scope("pnpm-workspace.yaml").ids).toContain("build");
  });

  it("runs both browser projects and full database contracts for execution and sharding changes", () => {
    for (const path of [
      ".github/workflows/verify.yml",
      "scripts/development/ci-plan.mjs",
      "src/workers/run-check.ts",
      "src/development/check-scheduling.ts",
      "src/development/check-units.ts",
      "src/development/browser-shards.ts",
      "scripts/development/browser-durations.json",
    ]) {
      const plan = scope(path);
      expect(plan.task("e2e").args, path).toEqual(
        expect.arrayContaining([
          ...projects,
          "tests/e2e/heroes.spec.ts",
          "tests/e2e/local-catalog.spec.ts",
          visualSpec,
        ]),
      );
      expect(plan.ids, path).not.toContain("visual");
      expect(plan.task("journeys").args, path).not.toContain("--grep");
      expect(plan.ids, path).toContain("database-contract");
      expect(plan.ids, path).toContain("build");
    }
  });

  it("runs both visual projects only for page dependencies and brand assets", () => {
    for (const path of [
      "src/app/globals.css",
      "src/components/catalog-header.tsx",
      "src/components/ability-tooltip.tsx",
      "public/brand/medota2-flowing-m.png",
      "public/brand/deleted-logo.png",
    ]) {
      const visual = scope(path).task("visual");
      expect(visual.args, path).toEqual([
        "test:e2e",
        visualSpec,
        ...projects,
        "--retries=1",
        "--max-failures=1",
      ]);
      expect(visual.inputs, path).toContain("public");
    }
    for (const path of [
      "src/components/map/map-viewer.tsx",
      "src/components/unit-catalog.tsx",
      "src/server/repositories/items.ts",
      "docs/current.md",
    ])
      expect(scope(path).ids, path).not.toContain("visual");
  });

  it("routes snapshots to their owning spec and avoids duplicate visual runs", () => {
    const snapshot =
      "tests/e2e/visual.spec.ts-snapshots/heroes-catalog-desktop-chromium-darwin.png";
    const header = "src/components/catalog-header.tsx";
    const plan = scope(header, snapshot);
    expect(plan.ids).not.toContain("visual");
    expect(plan.task("e2e").args).toContain(visualSpec);
    expect(plan.task("e2e").args).not.toContain(snapshot);
    expect(scope(header, "tests/e2e/heroes.spec.ts").ids).toContain("visual");
  });
});

describe("changed tests and distributed execution", () => {
  it("runs each unit file alone even when its name matches a product rule", () => {
    const files = readdirSync("tests/unit", {
      recursive: true,
      encoding: "utf8",
    }).filter((file) => /\.test\.tsx?$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const path = "tests/unit/" + file.replaceAll("\\", "/");
      const plan = scope("./" + path);
      expect(plan.task("unit").args, path).toEqual(["test", path]);
      expect(plan, path).toMatchObject({ browser: false, database: false });
      expect(plan.ids, path).not.toContain("benchmark");
    }
  });

  it("reuses overlapping selections and invalidates imported and declared dependencies", async () => {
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
    async function keys(paths: string[]) {
      const task = scope(...paths).task("unit");
      const result = await unitKeys(task, files, "local", paths);
      return Object.fromEntries(result.map(({ file, key }) => [file, key]));
    }
    const all = ["vitest.config.ts"];
    const before = await keys(all);
    expect(await keys([consumer])).toEqual({ [consumer]: before[consumer] });
    const expanded = await unitKeys(
      scope(mapped).task("unit"),
      files,
      "local",
      [source],
    );
    expect(expanded.map(({ file }) => file)).toEqual([consumer, mapped]);
    files.set(source, Buffer.from("export const rows = 2"));
    const after = await keys(all);
    expect(after[consumer]).not.toBe(before[consumer]);
    expect(after[mapped]).not.toBe(before[mapped]);
    expect(after[independent]).toBe(before[independent]);
    files.set("vitest.config.ts", Buffer.from("new config"));
    expect((await keys(all))[independent]).not.toBe(after[independent]);
  });

  it("widens a deletion or shared test input to all unit candidates", () => {
    for (const path of [
      "tests/unit/removed.test.ts",
      "tests/helpers/vpk-fixture.ts",
      "tests/fixtures/map-vision-presets.ts",
    ])
      expect(scope(path).task("unit").args, path).toEqual(["test"]);
  });

  it("keeps the unit lane inside the shared plan for mixed changes", () => {
    const lane = { lane: "unit" };
    const test = "tests/unit/hero-inventory.test.ts";
    const plan = createPlan(["src/components/hero-card.tsx", test]);
    const unit = executionPlan(plan, lane);
    expect(unit.tasks.map((task) => task.id)).toEqual(["unit"]);
    expect(unit.tasks[0].args).toContain(test);
    expect(unit.tasks[0].args).toContain("tests/unit/i18n.test.ts");
    expect(unit.tasks[0].args).not.toContain("tests/unit/hero-levels.test.tsx");
    expect(unit).toMatchObject({ browser: false, database: false });
    expect(executionPlan(createPlan(["README.md"]), lane).tasks).toEqual([]);
  });

  it("deduplicates equivalent test paths and rejects paths outside the checkout", () => {
    const test = "tests/unit/hero-inventory.test.ts";
    const plan = scope(test, "./" + test, test.replaceAll("/", "\\"));
    expect(plan.task("unit").args).toEqual(["test", test]);
    for (const path of [
      "../" + test,
      "/" + test,
      "C:\\repo\\" + test,
      "./--help",
    ])
      expect(() => createPlan([path]), path).toThrow(/workspace-relative/);
  });

  it("runs a changed browser test directly and widens deleted integration tests", () => {
    const integration = scope("tests/integration/deleted.test.ts");
    expect(integration.task("database").args).toEqual(["test:integration"]);
    const file = "tests/e2e/heroes.spec.ts";
    expect(scope(file).task("e2e").args).toEqual([
      "test:e2e",
      "--retries=1",
      ...projects,
      file,
      "--max-failures=1",
    ]);
  });

  it("runs new and changed journeys without title filters, widening deletions and mixed edits", () => {
    const spec = "tests/journeys/catalog-views.spec.ts";
    const args = scope(spec).task("journeys").args;
    expect(args).toContain(spec);
    expect(args).not.toContain("--grep");
    const mixed = scope(spec, "src/components/hero-card.tsx");
    expect(mixed.task("journeys").args).not.toContain(spec);
    hiddenFiles.add(spec);
    expect(scope(spec).task("journeys").args).not.toContain(spec);
    const added = scope("tests/journeys/new-flow.spec.ts");
    expect(added.task("journeys").args).not.toContain("--grep");
    added.journeys(["a completely new workflow title"]);
  });

  it("partitions every task exactly once and retains retry limits on browser shards", () => {
    const plan = createPlan(["pnpm-lock.yaml"]);
    const core = executionPlan(plan, { lane: "core" });
    const staticChecks = executionPlan(plan, { lane: "static" });
    const runtime = executionPlan(plan, { lane: "runtime" });
    expect(
      [...staticChecks.tasks, ...runtime.tasks].map((task) => task.id).sort(),
    ).toEqual(core.tasks.map((task) => task.id).sort());
    expect(
      runtime.tasks.every(
        (task) => task.kind !== "static" && task.kind !== "browser",
      ),
    ).toBe(true);
    const browser = executionPlan(plan, { lane: "browser", shard: "2/3" });
    expect(
      [...core.tasks, ...browser.tasks].map((task) => task.id).sort(),
    ).toEqual(plan.tasks.map((task) => task.id).sort());
    expect(browser.tasks.length).toBeGreaterThan(0);
    for (const task of browser.tasks) {
      expect(task.args).toContain("--shard=2/3");
      expect(task.args).toContain("--fully-parallel");
      expect(task.args).toContain("--retries=1");
      expect(task.args).toContain("--max-failures=1");
    }
    for (const options of [
      { lane: "unknown" },
      { lane: "core", shard: "1/3" },
      { lane: "browser", shard: "4/3" },
    ])
      expect(() => executionPlan(plan, options)).toThrow();
    expect(
      parseArguments(["--lane", "browser", "--shard", "1/3"]),
    ).toMatchObject({ lane: "browser", shard: "1/3" });
  });
});
