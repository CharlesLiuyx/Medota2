import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { atlas, roots, skillRoot } from "../documentation/inputs.mjs";

export function changedFiles(base) {
  const git = (args) =>
    execFileSync("git", args, { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 })
      .split("\0")
      .filter(Boolean);
  // --no-renames includes both old and new paths, so removed dependencies invalidate results.
  return [
    ...new Set([
      ...git(["diff", "--name-only", "--no-renames", "-z", base || "HEAD"]),
      ...git(["ls-files", "--others", "--exclude-standard", "-z"]),
    ]),
  ].sort();
}

export const unitSpec = /^tests\/unit\/.*\.test\.tsx?$/;
const toolchain =
  /^(\.nvmrc$|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|.*config\.(?:ts|mjs|json)|\.github\/workflows\/|scripts\/development\/|src\/testing\/|src\/development\/|src\/workers\/(?:dev|data-sync|storage-clean|run-test|run-check|prepare-stg|stg-data|typecheck|run-shared|bench|release))/;
const foundation =
  /^(src\/(?:domain|lib|config)\/|tests\/(?:fixtures|helpers)\/)/;
const data =
  /^(src\/(?:importers|server|workers)\/|drizzle\/|docker\/|docker-compose)/;
const ui = /^src\/(?:app|components)\//;
const sharedUi =
  /(?:layout\.tsx|globals\.css|app-shell|hero-tab-cache|infinite-list|components\/ui\/)/;
// The two visual contracts cover the hero catalog and ability detail, including
// their shared chrome. Keep unrelated map/unit changes on their own journeys.
const visualScope =
  /^(?:public\/brand\/|src\/app\/(?:layout\.tsx|globals\.css|heroes\/page\.tsx|abilities\/\[[^/]+\]\/page\.tsx)$|src\/components\/(?:ui\/|(?:app-shell|hero-tab-cache|release-navigation|language-switcher|hero-card|hero-crest|hero-filter-form|infinite-hero-catalog|live-catalog|use-live-catalog|catalog-header|catalog-view-switch|infinite-list|ability-tooltip|ability-type-label|damage-type|value-bounds|value-effects|ability-icon|attribute-link|attribute-icon|entity-reference|owner-attribute-list|version-link)(?:[./]|$)))/;
// Reviewed leaf components/resources have existing tests and no navigation or
// product-service responsibility. Missing sources/tests fall back to broad rules.
const focusedUnitScopes = new Map([
  ["scripts/development/sync.mjs", ["tests/unit/development-sync.test.ts"]],
  [
    "src/components/ui/dataset-badge.tsx",
    [
      "tests/unit/dataset-badge.test.tsx",
      "tests/unit/i18n.test.ts",
      "tests/unit/i18n-resources.test.ts",
    ],
  ],
  [
    "src/i18n/en.json",
    ["tests/unit/i18n.test.ts", "tests/unit/i18n-resources.test.ts"],
  ],
  [
    "src/i18n/zh-CN.json",
    ["tests/unit/i18n.test.ts", "tests/unit/i18n-resources.test.ts"],
  ],
  [
    "src/i18n/official-terms.json",
    ["tests/unit/i18n.test.ts", "tests/unit/i18n-resources.test.ts"],
  ],
]);
// The dependency-free plan is also consumed before Vitest is installed.
for (const path of [
  "scripts/development/check-plan.mjs",
  "scripts/development/check-plan.d.mts",
  "scripts/documentation/inputs.mjs",
])
  focusedUnitScopes.set(path, [
    "tests/unit/development-check-plan.test.ts",
    "tests/unit/development-check-runner.test.ts",
    "tests/unit/check-retry.test.ts",
    "tests/unit/ci-promotion.test.ts",
    "tests/unit/development-cancellation.test.ts",
    "tests/unit/publication.test.ts",
  ]);
// These CLI orchestration modules do not run in the product or change the data protocol.
// Fault-injection tests cover publication boundaries; unknown/new modules remain broad.
for (const path of [
  "src/workers/push.ts",
  "src/development/publication/candidate.ts",
  "src/development/publication/ci.ts",
  "src/development/publication/receipt.ts",
  "src/development/publication/workflow.ts",
])
  focusedUnitScopes.set(path, [
    "tests/unit/publication.test.ts",
    "tests/unit/publication-data.test.ts",
  ]);

// The check infrastructure has executable contracts of its own. Editing
// scheduling policy does not itself change the database schema or the app.
const toolingTests = new Map();
for (const [sources, tests] of [
  [
    [
      ".github/workflows/maintenance.yml",
      "scripts/development/doctor.mjs",
      "scripts/development/versions.mjs",
      "scripts/development/versions.d.mts",
      "src/development/doctor.ts",
    ],
    ["toolchain"],
  ],
  [
    [
      ".github/workflows/verify.yml",
      "scripts/development/ci-plan.mjs",
      "scripts/development/ci-plan.d.mts",
      "scripts/development/browser-durations.json",
    ],
    ["ci-promotion", "browser-shards"],
  ],
  [
    [
      "src/workers/run-check.ts",
      "src/development/check-units.ts",
      "src/development/check-retry.ts",
      "src/development/check-scheduling.ts",
      "src/development/check-timing.ts",
    ],
    [
      "development-check-plan",
      "development-check-runner",
      "development-cancellation",
      "check-retry",
    ],
  ],
  [
    [
      "src/development/browser-shards.ts",
      "src/development/browser-batch.ts",
      "src/development/warm-browser.ts",
      "src/development/warm-catalog.ts",
      "src/workers/run-shared-tests.ts",
    ],
    [
      "browser-shards",
      "browser-warmup",
      "browser-batch",
      "development-cancellation",
    ],
  ],
]) {
  for (const path of sources)
    toolingTests.set(
      path,
      tests.map((name) => "tests/unit/" + name + ".test.ts"),
    );
}

const journeyPatterns = {
  viewport: "viewport:",
  map: "map:",
  heroes: "heroes:",
  abilities: "abilities:",
  tooltips: "heroes and abilities:",
  units: "units:",
  items: "items:",
  attributes: "attributes:",
  releases: "heroes releases:",
  changes: "heroes changes:",
  locale: "heroes global (?:language|locale) ",
  names: "abilities, units, items names:",
};
const engine = /^src\/(?:importers|domain|lib)\/|^tests\/fixtures\/vpk\//;
const environment =
  /^src\/(?:server\/(?:environment|catalog-visibility)|domain\/environment|config\/|testing\/)|^docker|^drizzle\//;
const settings = [
  ".nvmrc",
  "pnpm-workspace.yaml",
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "tsconfig.check.json",
  ".env",
  ".env.local",
  ".env.development",
  ".env.development.local",
  ".env.test",
  ".env.production",
  ".env.production.local",
  "scripts/development",
  "scripts/documentation/inputs.mjs",
  "src/development",
  "src/workers/run-check.ts",
];
const allRuntime = [
  "src",
  "public",
  "tests/helpers",
  "tests/fixtures",
  "drizzle",
  "docker",
  "docker-compose.data-stack.yml",
  "docker-compose.test-run.yml",
  "next.config.ts",
  ...settings,
];
// Unit results can move between selections only when measured over the same inputs.
const unitInputs = [
  ...allRuntime,
  "tests/unit",
  ".github/workflows/verify.yml",
  "vitest.config.ts",
];
// These producers already have reviewed tests below. Keep the rest of the
// product plan (journeys, integration and benchmarks) independent of this list.
const catalogSearchPath =
  /^src\/(?:domain\/search\/|app\/api\/catalog\/search\/|(?:components|server\/services)\/catalog-search\.)/;
const catalogInputs = new Set([
  "src/server/services/hero-filters.ts",
  "src/server/services/ability-filters.ts",
  "src/server/services/catalog-cursor.ts",
  "src/domain/catalog-stream.ts",
]);
const parserTests = [
  "tests/unit/hero-adapter.test.ts",
  "tests/unit/ability-adapter.test.ts",
  "tests/unit/keyvalues-parser.test.ts",
];
// The checker also follows links into code, tests, CI and the lock file.
// Both the command and its repository test must invalidate on deleted targets.
const documentationInputs = [
  ...roots,
  "docs",
  skillRoot,
  "opencode.json",
  "dev-data.lock.json",
  ".github/workflows",
  "scripts/documentation",
  "scripts/analysis",
  "tests/unit",
  "tests/journeys",
  "tests/e2e",
  "playwright.shared.config.ts",
  ...allRuntime,
];

// File-backed map computation does not read the product database. store.ts and
// app/map still read Catalog metadata and retain the normal database checks.
const mapOnly =
  /^(?:src\/(?:domain\/map\/|importers\/dota-map\/|components\/map\/|presentation\/map-labels\.ts|server\/map\/(?:packages|navigation|vision|map-template)\.ts)|src\/workers\/(?:index-maps|extract-map-vpk|extract-local-map|import-public-map|import-local-map|import-map|enrich-map-economy|sample-map-vision)\.ts|tests\/unit\/map(?:[.-]))/;
const mapScope =
  /^(?:public\/map-wisdom\.svg$|src\/(?:domain\/map\/|importers\/dota-map\/|components\/map\/|presentation\/map-labels\.ts|server\/map\/|app\/(?:api\/)?map)|src\/workers\/[^/]*map|tests\/unit\/map(?:[.-]))/;
const unitScope =
  /(?:^src\/(?:domain\/units\.ts|importers\/dota-vpk\/unit-(?:adapter|snapshot)\.ts|server\/repositories\/units\.ts|workers\/import-unit-assets\.ts|app\/units\/|components\/unit)|unit-(?:assets|ability-icons)|tests\/unit\/unit-)/;
const mapTests = [
  "map",
  "map-currents",
  "map-economy",
  "map-import",
  "map-native",
  "map-navigation-source",
  "map-public",
  "map-route-client",
  "map-routing",
  "map-sync",
  "map-versions",
  "map-vision",
  "map-vision-source",
  "map-vision-sources",
  "map-hero-assets",
  "map-package-assets",
  "map-vision-client",
  "map-high-ground",
  "map-height-palette",
  "map-gestures",
  "map-grid-painter",
]
  .map((name) => `tests/unit/${name}.test.ts`)
  .concat(
    "tests/unit/map-viewer.test.tsx",
    "tests/unit/map-vision-panel.test.tsx",
  );
const unitTests = ["unit-adapter", "unit-source", "unit-assets"].map(
  (name) => `tests/unit/${name}.test.ts`,
);

// Reviewed ownership includes downstream consumers, not just matching filenames.
// Missing files/tests and new source paths retain the conservative fallback.
const moduleChecks = [
  {
    paths: [
      "src/presentation/ability-table-columns.ts",
      "src/domain/ability-purpose/ratings.ts",
      "src/components/ability-impact.tsx",
      "src/domain/ability-purpose/impact.ts",
      "src/server/services/ability-scenarios/impact/common.ts",
      "src/server/services/ability-scenarios/impact/disable.ts",
      "src/server/services/ability-scenarios/impact/empower.ts",
      "src/server/services/ability-scenarios/impact/forces.ts",
      "src/server/services/ability-scenarios/impact/growth.ts",
      "src/server/services/ability-scenarios/impact/index.ts",
      "src/server/services/ability-scenarios/impact/intel.ts",
      "src/server/services/ability-scenarios/impact/mobility.ts",
      "src/server/services/ability-scenarios/impact/protect.ts",
      "src/domain/ability-purpose/output.ts",
      "src/domain/ability-purpose/benchmark.ts",
      "src/server/services/ability-scenarios/formula.ts",
      "src/server/services/ability-scenarios/source.ts",
      "src/server/services/ability-scenarios/damage.ts",
      "src/server/services/ability-scenarios/mitigation.ts",
      "src/server/services/ability-scenarios/output.ts",
      "src/server/services/ability-scenarios/output-delivery.ts",
      "src/server/services/ability-scenarios/index.ts",
      "src/server/services/ability-scenarios/effects.ts",
      "src/components/ability-rating.tsx",
      "src/server/services/ability-damage.ts",
      "src/server/services/ability-rating-parameters.ts",
      "src/server/services/ability-table-ratings.ts",
      "src/components/ability-table-stat.tsx",
      "src/server/services/ability-table-parameters.ts",
      "src/server/services/ability-table-values.ts",
      "src/app/api/catalog/table-attributes/route.ts",
    ],
    tests: [
      "ability-table-columns.test.ts",
      "ability-ratings.test.ts",
      "ability-scenarios.test.ts",
      "ability-dps.test.ts",
      "ability-output.test.ts",
      "ability-impact.test.ts",
      "ability-purpose.test.ts",
      "catalog-table.test.ts",
      "grouped-table.test.tsx",
      "resource-loading.test.tsx",
    ],
    journeys: ["abilities", "heroes", "items", "units", "tooltips", "locale"],
  },
  {
    paths: [
      "src/components/ability-purpose-filters.tsx",
      "src/components/ability-purpose.tsx",
      "src/data/ability-purposes/6918.ts",
      "src/data/ability-purposes/6944.ts",
      "src/data/ability-purposes/6993.ts",
      "src/data/ability-purposes/7028.ts",
      "src/data/ability-purposes/definitions.ts",
      "src/data/ability-purposes/index.ts",
      "src/data/ability-purposes/reviews/baseline.ts",
      "src/data/ability-purposes/reviews/index.ts",
      "src/data/ability-purposes/reviews/types.ts",
      "src/domain/ability-purpose/filter.ts",
      "src/domain/ability-purpose/model.ts",
      "src/domain/ability-purpose/query.ts",
      "src/domain/ability-purpose/strength.ts",
      "src/domain/ability-purpose/taxonomy.ts",
      "src/server/ability-purpose/baseline.ts",
      "src/server/ability-purpose/dependencies.ts",
      "src/server/ability-purpose/notices.ts",
      "src/server/ability-purpose/queue.ts",
      "src/server/ability-purpose/review.ts",
      "src/server/ability-purpose/snapshot.ts",
      "src/server/ability-purpose/validate.ts",
      "src/server/catalog-version-snapshot.ts",
      "src/server/release-readiness.ts",
      "src/server/services/ability-filters.ts",
      "src/server/services/entity-version-diff.ts",
      "src/workers/import-catalog.ts",
      "src/workers/purpose-report.ts",
      "src/workers/refresh-catalog.ts",
      "src/workers/review-ability-purposes.ts",
    ],
    tests: [
      "ability-purpose.test.ts",
      "ability-purpose-review.test.ts",
      "ability-scenarios.test.ts",
      "ability-dps.test.ts",
      "ability-output.test.ts",
      "ability-impact.test.ts",
      "ability-table-columns.test.ts",
      "release-readiness.test.ts",
      "ability-filters.test.ts",
      "catalog-replica.test.ts",
      "catalog-table.test.ts",
      "entity-version-diff.test.ts",
      "catalog-cursor.test.ts",
    ],
    journeys: [
      "abilities",
      "heroes",
      "tooltips",
      "changes",
      "releases",
      "locale",
    ],
    database: true,
  },
  {
    paths: [
      "src/importers/valve-assets/extraction-manifest.ts",
      "src/workers/extract-vpk-assets.ts",
      "src/workers/refresh-catalog.ts",
      "src/importers/valve-assets/item-assets.ts",
      "src/importers/valve-assets/item-supplements.ts",
      "src/workers/import-item-assets.ts",
    ],
    tests: [
      "catalog-assets.test.ts",
      "extract-vpk-assets.test.ts",
      "item-assets.test.ts",
      "item-source.test.ts",
      "item-adapter.test.ts",
    ],
    journeys: ["items", "releases"],
    database: true,
  },
  {
    paths: [
      "src/domain/attribute-rules.ts",
      "src/data/patch-notes/7.42.manifest.json",
      "src/data/patch-notes/7.42a.manifest.json",
      "src/app/research/page.tsx",
      "src/app/research/research.tsx",
      "src/domain/research/studies.ts",
      "src/domain/research/timeline.ts",
      "src/domain/research/evidence.ts",
    ],
    tests: [
      "strategy-research.test.ts",
      "attributes.test.ts",
      "hero-levels.test.tsx",
      "hero-inventory.test.ts",
      "catalog-table.test.ts",
    ],
    journeys: ["heroes", "abilities", "attributes"],
    database: true,
  },
  {
    paths: [
      "src/domain/hero-build.ts",
      "src/domain/hero-inventory.ts",
      "src/presentation/ability-upgrades.ts",
      "src/presentation/ability-levels.ts",
      "src/components/hero-build-provider.tsx",
      "src/components/shadowraze-card.tsx",
      "src/presentation/hero-stats-expression.ts",
      "src/presentation/hero-talents.ts",
      "src/presentation/hero-ability-stats.ts",
    ],
    tests: [
      "hero-levels.test.tsx",
      "hero-inventory.test.ts",
      "hero-status-catalog.test.ts",
      "shadowraze-card.test.tsx",
    ],
    journeys: ["heroes", "abilities", "tooltips"],
    database: false,
  },
  {
    paths: [
      "src/domain/items.ts",
      "src/domain/item-parameter-labels.ts",
      "src/importers/dota-vpk/item-adapter.ts",
      "src/importers/dota-vpk/item-snapshot.ts",
      "src/importers/dota-vpk/item-coverage.ts",
      "scripts/analysis/audit-item-coverage.ts",
      "scripts/analysis/build-item-parameter-labels.ts",
      "src/importers/dota-vpk/item-sources.ts",
      "src/server/repositories/items.ts",
    ],
    tests: [
      "item-adapter.test.ts",
      "item-source.test.ts",
      "item-assets.test.ts",
      "hero-inventory.test.ts",
      "attributes.test.ts",
      "hero-status-catalog.test.ts",
      "entity-changes.test.ts",
      "change-impact.test.ts",
      "map-vision-sources.test.ts",
      "map-vision-panel.test.tsx",
      "map-viewer.test.tsx",
    ],
    journeys: [
      "items",
      "heroes",
      "tooltips",
      "attributes",
      "names",
      "changes",
      "map",
    ],
    database: true,
  },
  {
    paths: [
      "src/server/repositories/assets.ts",
      "src/server/repositories/item-icon-groups.ts",
    ],
    tests: [
      "catalog-assets.test.ts",
      "asset-route.test.ts",
      "item-icon-groups.test.ts",
      "hero-inventory-resource.test.ts",
    ],
    journeys: ["heroes", "abilities", "units", "items", "tooltips"],
    database: true,
  },
  {
    paths: [
      // HERO_STATS_FIELDS is also consumed by the hero repository's SQL projection.
      "src/presentation/hero-stats.ts",
      "src/domain/hero-stats.ts",
      "src/domain/hero-stats-expression.ts",
      "src/importers/dota-vpk/inventory-adapter.ts",
      "src/importers/dota-vpk/neutral-pool.ts",
      "src/importers/dota-vpk/hero-status-adapter.ts",
      "src/server/services/hero-inventory.ts",
      "src/app/api/catalog/hero-inventory/route.ts",
      "src/server/services/hero-status-catalog.ts",
    ],
    tests: [
      "hero-inventory.test.ts",
      "hero-inventory-resource.test.ts",
      "item-icon-groups.test.ts",
      "hero-status-catalog.test.ts",
      "hero-levels.test.tsx",
      "shadowraze-card.test.tsx",
    ],
    journeys: ["heroes", "abilities", "tooltips"],
    database: true,
  },
].map((module) => ({
  ...module,
  tests: module.tests.map((name) => `tests/unit/${name}`),
}));

// Keep diagnostic coverage opt-in. This same plan is used before installation,
// by local checks and by the GitHub Actions dispatcher.
export function createPlan(inputPaths, { extended = false } = {}) {
  const paths = [
    ...new Set(
      inputPaths.map((path) =>
        path
          .replaceAll("\\", "/")
          .replace(/^(?:\.\/)+/, "")
          .replace(/\/+(?:\.\/+)*/g, "/"),
      ),
    ),
  ].sort();
  if (
    paths.some(
      (path) =>
        !path ||
        /^(?:[A-Za-z]:|\/)/.test(path) ||
        path.split("/").includes("..") ||
        path.startsWith("-"),
    )
  )
    throw new Error("Check paths must be workspace-relative paths.");
  const tasks = [];
  function add(id, reason, args, inputs, kind = "static") {
    tasks.push({
      id,
      reason,
      command: "pnpm",
      args: kind === "browser" ? [...args, "--max-failures=1"] : args,
      inputs: [...new Set([...inputs, ...settings])],
      kind,
    });
  }
  const existing = paths.filter((path) => existsSync(path));
  const formatting = existing.filter(
    (path) =>
      (path === atlas || /\.(?:md|json|mjs|ts|tsx|css|ya?ml)$/.test(path)) &&
      !path.startsWith("docs/reviews/"),
  );
  if (formatting.length)
    add(
      "format",
      "改动文件的格式",
      ["exec", "prettier", "--check", ...formatting],
      [...formatting, ".prettierignore", ".prettierrc.json"],
    );
  const lintFiles = existing.filter((path) => /\.(?:ts|tsx|mjs)$/.test(path));
  if (lintFiles.length)
    add(
      "lint",
      "改动的代码和脚本",
      ["exec", "eslint", ...lintFiles],
      [...lintFiles, "eslint.config.mjs"],
    );
  if (paths.length)
    add(
      "docs",
      "文档索引、链接、命令和客户端入口；代码删除也可能使引用失效",
      ["docs:check"],
      documentationInputs,
    );
  if (paths.some((path) => path.startsWith("scripts/documentation/")))
    add(
      "docs-tests",
      "文档门禁的缺失引用、替代环和预算回归",
      ["exec", "node", "--test", "scripts/documentation/check.test.mjs"],
      documentationInputs,
    );
  const runtimePaths = paths.filter(
    (path) =>
      (!path.startsWith("scripts/documentation/") ||
        focusedUnitScopes.has(path)) &&
      /^(\.nvmrc$|src\/|public\/brand\/|public\/map-wisdom\.svg$|tests\/|scripts\/|drizzle\/|docker|.*config\.|package\.json|pnpm-(?:lock|workspace)\.yaml|\.github\/)/.test(
        path,
      ),
  );
  if (!runtimePaths.length)
    return {
      schemaVersion: 1,
      paths,
      tasks,
      browser: false,
      database: false,
      summary: paths.length
        ? "文档或说明变更，无需产品数据库和浏览器"
        : "0 项检查",
    };
  // Test filenames are selectors, not product paths. A map or hero test
  // alone must not trigger unrelated tests, pages, fixtures or benchmarks.
  const explicitUnit = runtimePaths.filter(
    (path) => unitSpec.test(path) && existsSync(path),
  );
  const productPaths = runtimePaths.filter(
    (path) => !path.startsWith("tests/"),
  );
  const focusedTests = (path) =>
    focusedUnitScopes.get(path) ??
    (!extended ? toolingTests.get(path) : undefined);
  const focused = productPaths.filter(
    (path) =>
      existsSync(path) && focusedTests(path)?.every((test) => existsSync(test)),
  );
  const modules = moduleChecks.filter(
    (module) =>
      runtimePaths.some(
        (path) => module.paths.includes(path) && existsSync(path),
      ) && module.tests.every((test) => existsSync(test)),
  );
  const modularPaths = new Set(
    modules.flatMap((module) =>
      module.paths.filter((path) => existsSync(path)),
    ),
  );
  const flowPaths = runtimePaths.filter(
    (path) =>
      !path.startsWith("tests/unit/") &&
      !focused.includes(path) &&
      !modularPaths.has(path),
  );
  const catalogSearch = flowPaths.some((path) => catalogSearchPath.test(path));
  const wide = flowPaths.some((path) => toolchain.test(path));
  const checkExecution =
    extended &&
    flowPaths.some(
      (path) => toolingTests.has(path) || path === "src/development/runtime.ts",
    );
  const nonMap = flowPaths.filter((path) => !mapOnly.test(path));
  const hasMap = flowPaths.some(
    (path) =>
      mapScope.test(path) ||
      /hero-minimap|hero-map-assets|vision-presets|hero-icons/.test(path),
  );
  const hasUnits = flowPaths.some((path) => unitScope.test(path));
  const catalogTableUi = flowPaths.some((path) =>
    /^src\/components\/(?:catalog-table-header|entity-catalog-table)(?:[./]|$)/.test(
      path,
    ),
  );
  const catalogData =
    wide ||
    nonMap.some(
      (path) =>
        !unitScope.test(path) && (data.test(path) || foundation.test(path)),
    );
  const hasData =
    wide ||
    modules.some(
      (module) =>
        module.database &&
        productPaths.some(
          (path) => module.paths.includes(path) && (extended || !ui.test(path)),
        ),
    ) ||
    nonMap.some(
      (path) => data.test(path) || (extended && foundation.test(path)),
    );
  const hasUi =
    wide ||
    flowPaths.some((path) => /^src\/(?:i18n\/|proxy\.ts$)/.test(path)) ||
    nonMap.some((path) => !unitScope.test(path) && ui.test(path));
  const hasEngine = nonMap.some((path) => engine.test(path));
  const dbContract =
    checkExecution || runtimePaths.some((path) => environment.test(path));
  if (
    runtimePaths.includes("tsconfig.check.json") ||
    runtimePaths.some(
      (path) => /\.[cm]?[jt]sx?$/.test(path) || toolchain.test(path),
    )
  )
    add(
      "types",
      "相关 TypeScript 或工具链变化；复用编译器的项目增量结果",
      ["typecheck"],
      [
        ...allRuntime,
        "tests",
        "drizzle.config.ts",
        "vitest.integration.config.ts",
        "playwright.config.ts",
        "playwright.shared.config.ts",
        "vitest.config.ts",
      ],
    );
  const viewportPreload = flowPaths.some((path) =>
    /viewport-assets|catalog-viewport|catalog-image|valve-asset-image-loader|inline-ability-name|hero-crest|unit-portrait|ability-icon|item-icon|hero-tab-cache|hero-detail-controls|tab-preload|release-navigation|api\/catalog\/viewport|ui\/entity-tabs|infinite-list|infinite-hero-catalog|use-live-catalog|browser\/catalog-replica|app\/units\/loading/.test(
      path,
    ),
  );
  const unknownSources = nonMap.filter(
    (path) =>
      path.startsWith("src/") &&
      !(
        existsSync(path) &&
        (catalogInputs.has(path) || catalogSearchPath.test(path))
      ) &&
      !ui.test(path) &&
      !unitScope.test(path) &&
      !/^src\/importers\/dota-vpk\//.test(path),
  );
  const sharedUnitInput = runtimePaths.some(
    (path) =>
      /^tests\/(?:helpers|fixtures)\//.test(path) ||
      (path.startsWith("tests/unit/") && !explicitUnit.includes(path)),
  );
  const related = unknownSources.filter(
    (path) =>
      /^src\/(?:domain|lib|server\/(?:services|repositories)|presentation)\/.*\.tsx?$/.test(
        path,
      ) && existsSync(path),
  );
  if (wide || unknownSources.length !== related.length || sharedUnitInput)
    add(
      "unit",
      "工具链、共享依赖或未知影响范围，逐文件核对全部单测的通过记录",
      ["test"],
      unitInputs,
    );
  else {
    const unitFiles = new Set([
      ...explicitUnit,
      ...focused.flatMap(focusedTests),
      ...modules.flatMap((module) => module.tests),
    ]);
    if (
      productPaths.some((path) =>
        /hero-stats|attribute-mechanics|map\/routing|hero-build/.test(path),
      )
    )
      unitFiles.add("tests/unit/strategy-research.test.ts");
    if (catalogSearch)
      for (const test of [
        "catalog-search",
        "catalog-replica",
        "attributes",
        "hero-inventory",
      ])
        unitFiles.add("tests/unit/" + test + ".test.ts");
    if (viewportPreload) {
      unitFiles.add("tests/unit/viewport-assets.test.ts");
      unitFiles.add("tests/unit/valve-asset-image-loader.test.ts");
    }
    if (hasUi || hasMap || hasUnits) {
      unitFiles.add("tests/unit/i18n.test.ts");
      unitFiles.add("tests/unit/i18n-resources.test.ts");
    }
    // The vocabulary check also reads source text outside the import graph.
    if (
      productPaths.some(
        (path) =>
          !path.includes("/api/") &&
          /^src\/(?:(?:app|components|presentation|domain\/map)\/.*\.tsx?$|domain\/(?:items|units)\.ts$)/.test(
            path,
          ),
      )
    )
      unitFiles.add("tests/unit/i18n-resources.test.ts");
    // Imported components already pull in their consumers through unitKeys.
    // Styling or a shared control alone need not run every map algorithm.
    if (
      hasMap &&
      (extended ||
        flowPaths.some((path) => mapScope.test(path) && !ui.test(path)))
    )
      mapTests.forEach((path) => unitFiles.add(path));
    if (hasUnits) unitTests.forEach((path) => unitFiles.add(path));
    // Keep cross-module checks only where imports miss a business contract
    // (for example a cursor, a shared list, or an asset read by name).
    const affects = (pattern) =>
      productPaths.some((path) => pattern.test(path));
    const include = (...names) =>
      names.forEach((name) => unitFiles.add("tests/unit/" + name));
    if (affects(/development\/peers\/|peer-data|peer-preview|public-layers/))
      include("peer-data.test.ts", "map-public.test.ts", "map-sync.test.ts");
    if (hasEngine && (extended || affects(/^src\/importers\//)))
      parserTests.forEach((path) => unitFiles.add(path));
    if (affects(/filters|catalog-cursor|catalog-stream/))
      include(
        "hero-filters.test.ts",
        "ability-filters.test.ts",
        "catalog-cursor.test.ts",
      );
    if (
      affects(
        /value-effects|value-bounds|inventory-bounds|ability-value-audit|audit-catalog|ability-type-label|ability-tooltip|hero-inventory|inventory-adapter|hero-status-adapter|hero-stats|hero-talents|hero-ability-stats|attribute-rules|patch-notes\/.*manifest\.json/,
      )
    )
      include("value-effects.test.ts");
    if (affects(/hero-inventory|hero-build-provider/))
      include("hero-inventory-resource.test.ts", "resource-loading.test.tsx");
    if (
      affects(
        /catalog-table-column-settings|catalog-table-columns|entity-catalog-table/,
      )
    )
      include(
        "ability-table-columns.test.ts",
        "catalog-search.test.ts",
        "catalog-table-source.test.ts",
        "catalog-table.test.ts",
        "grouped-table.test.tsx",
      );
    if (affects(/catalog-replica|repositories\/abilities\.ts/))
      include("catalog-replica.test.ts", "catalog-search.test.ts");
    if (
      affects(
        /app\/(?:units|items)\/page\.tsx|components\/(?:unit|item)-catalog\.tsx|catalog-projections|dota-vpk\/(?:unit|item)-adapter/,
      )
    )
      include(
        "unit-adapter.test.ts",
        "item-adapter.test.ts",
        "entity-names.test.ts",
        "game-localization.test.ts",
        "catalog-search.test.ts",
        "catalog-table.test.ts",
      );
    if (
      affects(
        /changes|change-impact|change-notes|entity-reference|entity-preview/,
      )
    )
      include("change-impact.test.ts", "entity-changes.test.ts");
    if (
      affects(
        /(?:data-table|grouped-table|catalog-table-header|table-sticky-cells|table-frozen-columns|table-cell-spans)/,
      )
    )
      include("grouped-table.test.tsx", "detail-infinite-lists.test.tsx");
    if (
      viewportPreload ||
      catalogSearch ||
      affects(
        /attribute-catalog|catalog-view-switch|deferred-resource|entity-catalog-table|owner-attribute-list|api\/attributes\/(?:owner|route)|app\/attributes\/|use-page-resource|use-catalog-table-attributes/,
      )
    )
      include("resource-loading.test.tsx");
    if (
      affects(
        /owner-attribute-list|api\/attributes\/(?:owner|route)|services\/attribute-catalog|app\/attributes\//,
      )
    )
      include("attributes.test.ts", "owner-attributes.test.ts");
    if (
      affects(
        /hero-(?:build|inventory|section-nav|stat|overview|abilities|detail-controls)|hero-reference-text|inline-ability-name|ability-text|ability-hover-card|ability-references|ability-tooltip|damage-type|hover-tooltip|use-page-resource/,
      )
    )
      include("hero-levels.test.tsx");
    if (affects(/hover-tooltip/)) include("hover-tooltip.test.tsx");
    if (affects(/hero-facet-section|app\/heroes\/\[slug\]\/page/))
      include("hero-facet-section.test.tsx");
    if (
      affects(
        /repositories\/(?:catalog-database|heroes|abilities)\.ts|services\/releases\.ts|app\/abilities\/page\.tsx/,
      )
    )
      include("catalog-database.test.ts");
    if (affects(/gameplay-version|services\/releases\.ts/))
      include("gameplay-version.test.ts");
    if (
      affects(
        /app\/changes\/page|changes-filters|changes-results|data-unavailable/,
      )
    )
      include("changes-availability.test.tsx");
    if (
      affects(
        /map\/(?:overview|raster-cache|map-viewer|assets|store|collection|packages)|api\/catalog\/viewport/,
      )
    )
      include("map-versions.test.ts", "map-viewer.test.tsx");
    if (
      affects(
        /dota-vpk\/(?:source-cache|item-snapshot|unit-snapshot)|game-localization/,
      )
    )
      include(
        "game-localization.test.ts",
        "item-adapter.test.ts",
        "unit-adapter.test.ts",
        "item-source.test.ts",
        "unit-source.test.ts",
        "vpk-source-cache.test.ts",
      );
    if (
      affects(
        /hero-catalog-warmup|app\/heroes\/page\.tsx|repositories\/units|dota-vpk\/(?:source-cache|unit-snapshot)/,
      )
    )
      include("hero-catalog-warmup.test.ts");
    if (
      affects(
        /entity-version-diff|entity-changes|projection-size|release-changes|change-resource|changes?-audit|changes-table|app\/changes\/page|game-localization|repositories\/(?:units|items)/,
      )
    )
      include("change-resources.test.ts", "changes-availability.test.tsx");
    if (
      affects(
        /entity-version-diff|change-resource|change-priority|resource-scope|app\/changes\/page/,
      )
    )
      include("change-process-cache.test.ts");
    if (
      affects(
        /change-priority|entity-version-diff|entity-changes|release-changes|change-resource|projection-size|catalog-version-snapshot|services\/releases|app\/changes\/page/,
      )
    )
      include("change-priority.test.ts");
    if (
      affects(
        /entity-version-diff|entity-changes|projection-size|release-changes/,
      )
    )
      include("entity-version-diff.test.ts", "entity-changes.test.ts");
    if (affects(/infinite|live-catalog|hover-tooltip|changes-audit/))
      include("infinite-list.test.tsx");
    if (affects(/components\/development-workbench/))
      include("development-workbench.test.tsx");
    if (affects(/hero-minimap|hero-icons|vision-presets/))
      include("hero-minimap-assets.test.ts");
    if (affects(/assets|asset-route|valve-asset|item-icon-groups/))
      include(
        "catalog-assets.test.ts",
        "asset-route.test.ts",
        "item-icon-groups.test.ts",
      );
    if (
      affects(
        /map-package-assets|map-unit-bindings|package-icons|map-template|import-map-icons/,
      )
    )
      include("map-package-assets.test.ts");
    if (dbContract)
      [
        "environment-contract",
        "environment-connections",
        "environment-isolation",
        "data-stack-lifecycle",
      ].forEach((name) => unitFiles.add(`tests/unit/${name}.test.ts`));
    if (unitFiles.size || related.length) {
      add(
        "unit",
        "按已有合同和实际导入选择单测，未找到消费者时扩大范围",
        ["test", ...unitFiles],
        unitInputs,
      );
      if (related.length) tasks.at(-1).related = related;
    }
  }
  if (extended) {
    addDiagnostics(add, {
      paths,
      existing,
      flowPaths,
      modules,
      catalogSearch,
      catalogData,
      catalogTableUi,
      checkExecution,
      hasUi,
      hasUnits,
      wide,
      viewportPreload,
    });
  } else {
    addDeliveryBrowser(add, paths, wide);
  }
  const integrationChanged = paths.some((path) =>
    path.startsWith("tests/integration/"),
  );
  if ((hasData || integrationChanged) && !dbContract)
    add(
      "database",
      "数据处理或查询变化：保存、原子更新与固定版本查询",
      integrationChanged
        ? [
            "test:integration",
            ...existing.filter((path) =>
              /^tests\/integration\/.*\.test\.[jt]sx?$/.test(path),
            ),
          ]
        : [
            "test:integration",
            "--testNamePattern",
            "enforces canonical|partially materialized|bidirectional catalog|applies the checked",
          ],
      [...allRuntime, "tests/integration", "vitest.integration.config.ts"],
      "database",
    );
  if (dbContract)
    add(
      "database-contract",
      "数据库身份、权限、迁移或环境规则变化，需要完整合同检查",
      ["test:integration:isolated"],
      [...allRuntime, "tests/integration", "vitest.integration.config.ts"],
      "database",
    );
  if (extended && hasEngine)
    add(
      "benchmark",
      "解析或计算相关实现变化，记录当前小样例基线",
      ["bench", "--iterations", "5"],
      [...allRuntime, "tests/fixtures/vpk"],
      "benchmark",
    );
  // Development and production use different CSS compilers. Local style edits
  // must pass the production compiler too, including deleted module imports.
  if (wide || flowPaths.some((path) => /^src\/.*\.css$/.test(path)))
    add(
      "build",
      "工具链或样式变化；核对正式编译与当前单一 Web 发布单元",
      ["release", "--build-only"],
      [...allRuntime, "public"],
      "build",
    );
  return {
    schemaVersion: 1,
    paths,
    tasks,
    browser: tasks.some((task) => task.kind === "browser"),
    database: tasks.some((task) =>
      ["browser", "database", "build"].includes(task.kind),
    ),
    summary: `${tasks.length} 项检查；每项列出触发原因，复用条件匹配的通过结果`,
  };
}

// One shared web entry and the isolation of the catalog are the delivery
// contract. A changed test file can still be exercised directly; a whole
// feature delivery must not expand into every UI flow or every screenshot.
const smokeInput =
  /^(?:src\/(?:app\/(?:layout\.tsx|api\/catalog\/)|proxy\.ts|server\/(?:environment\/|catalog-visibility)|browser\/catalog-replica\.ts|development\/(?:browser-batch|warm-browser)\.ts|workers\/run-shared-tests\.ts)|tests\/helpers\/|playwright(?:\.shared)?\.config\.ts)/;

function addDeliveryBrowser(add, paths, wide) {
  const browserPaths = paths.filter(
    (path) =>
      /^tests\/(?:journeys|e2e)\//.test(path) && !path.includes("-snapshots/"),
  );
  const onlySpec = browserPaths.length === 1 && browserPaths[0];
  if (
    onlySpec &&
    /\.spec\.[jt]sx?$/.test(onlySpec) &&
    existsSync(onlySpec) &&
    !wide &&
    !paths.some((path) => smokeInput.test(path))
  ) {
    const journey = onlySpec.startsWith("tests/journeys/");
    add(
      journey ? "journeys" : "e2e",
      "直接验证改动的浏览测试文件",
      journey
        ? [
            "exec",
            "tsx",
            "src/workers/run-shared-tests.ts",
            "journeys",
            "--retries=1",
            onlySpec,
          ]
        : [
            "test:e2e",
            "--retries=1",
            "--project=desktop-chromium",
            "--project=mobile-chromium",
            onlySpec,
          ],
      [
        ...allRuntime,
        onlySpec,
        "playwright.config.ts",
        "playwright.shared.config.ts",
      ],
      "browser",
    );
    return;
  }
  if (
    wide ||
    browserPaths.length ||
    paths.some((path) => smokeInput.test(path))
  )
    add(
      "e2e",
      "检查图鉴 API 环境身份和导入失败后旧数据仍然可读",
      [
        "test:e2e",
        "--project=desktop-chromium",
        "--retries=1",
        "--warm-scopes=smoke",
        "--grep",
        "@smoke",
      ],
      [...allRuntime, "tests/e2e", "playwright.config.ts"],
      "browser",
    );
}

function addDiagnostics(
  add,
  {
    paths,
    existing,
    flowPaths,
    modules,
    catalogSearch,
    catalogData,
    catalogTableUi,
    checkExecution,
    hasUi,
    hasUnits,
    wide,
    viewportPreload,
  },
) {
  const journeys = new Set(modules.flatMap((module) => module.journeys));
  const affects = (pattern) => flowPaths.some((path) => pattern.test(path));
  function include(...names) {
    for (const name of names) journeys.add(name);
  }
  const sharedResources = affects(
    /^src\/(?:browser\/(?:resources|persistent-resources|catalog-replica)\.ts|lib\/resource-cache\.ts|server\/services\/resource-scope\.ts)$/,
  );
  const localeRuntime = affects(/^src\/(?:i18n\/|proxy\.ts$)/);
  const shared = wide || localeRuntime || sharedResources || affects(sharedUi);

  if (shared)
    include(
      "heroes",
      "abilities",
      "units",
      "items",
      "attributes",
      "releases",
      "changes",
      "locale",
    );
  if (catalogData)
    include("heroes", "abilities", "releases", "changes", "names");
  if (catalogSearch)
    include(
      "heroes",
      "abilities",
      "items",
      "units",
      "changes",
      "attributes",
      "map",
    );
  if (
    catalogTableUi ||
    affects(
      /catalog-view|catalog-table|grouped-table|table-frozen-columns|attribute-summary-details|attribute-formula-text|attribute-value-effects|api\/attributes\/preview/,
    )
  )
    include("heroes", "abilities", "units", "items");
  if (
    wide ||
    sharedResources ||
    affects(
      /hero-minimap|hero-map-assets|vision-presets|hero-icons|^src\/(?:components\/map\/|server\/map\/(?:store|collection|vision)\.ts|app\/(?:api\/)?map\/)/,
    )
  )
    include("map");
  if (viewportPreload) include("viewport");
  if (hasUnits) include("units");
  if (hasUi && affects(/abilit|damage-type/)) include("abilities");
  if (
    (hasUi && affects(/hero/)) ||
    affects(
      /hero-status|hero-inventory|inventory-adapter|ability-upgrades|neutral-pool|value-effects|value-bounds|inventory-bounds|ability-type-label|damage-type|ability-tooltip/,
    )
  )
    include("heroes");
  if (affects(/items|item-/)) include("items");
  if (affects(/development\/peers\/|peer-data|peer-preview|public-layers/))
    include("map", "items", "releases");
  if (
    affects(
      /attribute|item-adapter|item-parameter|unit-adapter|damage-type|ability-tooltip|unit-stats/,
    )
  )
    include("attributes");
  if (affects(/releases?|version-link/)) include("releases");
  if (
    affects(
      /changes|change-audit|change-resource|change-priority|hover-tooltip|change-impact|change-notes|entity-reference|entity-preview|entity-version-diff|patch-notes|data-unavailable/,
    )
  )
    include("changes");
  if (affects(/entity-names/)) include("names");
  if (hasUi && !journeys.size) include("heroes", "abilities");
  if (
    affects(
      /inline-ability-name|ability-text|ability-hover-card|ability-references|hero-reference-text/,
    )
  )
    include("heroes", "abilities", "attributes", "changes");
  if (journeys.has("heroes") || journeys.has("abilities")) include("tooltips");

  // Editing a journey must execute the test even if its title is new or renamed.
  const changedJourneys =
    checkExecution || paths.some((path) => path.startsWith("tests/journeys/"));
  const journeyPaths = paths.filter((path) =>
    path.startsWith("tests/journeys/"),
  );
  // Direct spec edits are bounded only when no product scope is also selected.
  // Deleted specs and helpers still widen to the remaining complete suite.
  const directJourneySpecs =
    !modules.length &&
    !flowPaths.some((path) => !/^tests\/(?:journeys|unit)\//.test(path)) &&
    journeyPaths.length &&
    journeyPaths.every(
      (path) => /\.spec\.[jt]sx?$/.test(path) && existsSync(path),
    )
      ? journeyPaths
      : [];
  if (journeys.size || changedJourneys)
    add(
      "journeys",
      changedJourneys
        ? directJourneySpecs.length
          ? "执行改动的完整旅程文件，覆盖新增及改名用例"
          : "混合范围、删除或公共测试依赖变化，执行全部旅程"
        : `受影响的使用流程：${[...journeys].join("、")}；失败用例单独重试一次`,
      [
        "exec",
        "tsx",
        "src/workers/run-shared-tests.ts",
        "journeys",
        // Playwright retries only the failed case in a fresh worker/context.
        // Passed cases remain valid within this run; source/data drift is still
        // rejected by run-shared-tests and run-check after the entire run.
        "--retries=1",
        ...(changedJourneys
          ? directJourneySpecs
          : [
              `--warm-scopes=${[...journeys].join(",")}`,
              "--grep",
              `(?:^|\\s)(?:${[...journeys].map((name) => journeyPatterns[name]).join("|")})`,
            ]),
      ],
      [...allRuntime, "tests/journeys", "playwright.shared.config.ts"],
      "browser",
    );
  const replicaChanged =
    sharedResources ||
    flowPaths.some((path) =>
      /src\/(?:browser\/catalog-replica|server\/services\/catalog-replica|domain\/catalog-replica)\.ts$/.test(
        path,
      ),
    );
  const heroNavigationChanged = flowPaths.some(
    (path) =>
      path === "src/components/hero-section-nav.tsx" ||
      path === "src/components/hero-detail-controls.ts",
  );
  const abilityCardChanged = flowPaths.includes(
    "src/components/ability-card.tsx",
  );
  const e2eChanged =
    heroNavigationChanged ||
    abilityCardChanged ||
    checkExecution ||
    replicaChanged ||
    paths.some((path) => path.startsWith("tests/e2e/"));
  const e2eSpecs = new Set(
    existing.filter((path) => /^tests\/e2e\/.*\.spec\.[jt]sx?$/.test(path)),
  );
  if (heroNavigationChanged) e2eSpecs.add("tests/e2e/heroes.spec.ts");
  if (abilityCardChanged) e2eSpecs.add("tests/e2e/abilities.spec.ts");
  if (replicaChanged) e2eSpecs.add("tests/e2e/local-catalog.spec.ts");
  for (const path of paths) {
    const owner = path.match(
      /^(tests\/e2e\/.*\.spec\.[jt]sx?)-snapshots\//,
    )?.[1];
    if (owner && existsSync(owner)) e2eSpecs.add(owner);
  }
  // Full diagnostics and deleted specs use native discovery, including new files.
  if (
    checkExecution ||
    paths.some(
      (path) =>
        /^tests\/e2e\/.*\.spec\.[jt]sx?$/.test(path) && !existsSync(path),
    )
  )
    e2eSpecs.clear();
  if (e2eChanged)
    add(
      "e2e",
      "直接执行改动的既有浏览器测试；测试被删除时验证剩余流程",
      [
        "test:e2e",
        "--retries=1",
        "--project=desktop-chromium",
        "--project=mobile-chromium",
        ...e2eSpecs,
      ],
      [
        ...allRuntime,
        "tests/e2e",
        "playwright.config.ts",
        "playwright.shared.config.ts",
      ],
      "browser",
    );
  const visualSpec = "tests/e2e/visual.spec.ts";
  const visualCovered =
    e2eChanged && (!e2eSpecs.size || e2eSpecs.has(visualSpec));
  if (
    !visualCovered &&
    (wide || localeRuntime || flowPaths.some((path) => visualScope.test(path)))
  )
    add(
      "visual",
      "英雄目录／技能详情或共同布局与品牌资源变化：核对桌面和移动视觉合同",
      [
        "test:e2e",
        visualSpec,
        "--project=desktop-chromium",
        "--project=mobile-chromium",
        "--retries=1",
      ],
      [...allRuntime, "tests/e2e", "playwright.config.ts"],
      "browser",
    );
}

const allWarmRoutes = [
  "heroes",
  "abilities",
  "units",
  "items",
  "map",
  "changes",
  "attributes",
  "heroes/antimage",
  "abilities/antimage_blink",
  "units/npc_dota_roshan",
  "items/item_blink",
  "attributes/armor",
  "attributes/dispel-type",
  "attributes/strength",
  "attributes/health",
  "design-system",
  "dev/database",
];
/** Keep route warmup tied to the same selected journey scopes; unknown scopes stay conservative. */
export function warmRoutesForScopes(scopes) {
  if (
    !scopes?.length ||
    scopes.some((scope) => !Object.hasOwn(journeyPatterns, scope)) ||
    scopes.some((scope) =>
      ["locale", "names", "releases", "viewport"].includes(scope),
    )
  )
    return allWarmRoutes;
  const modules = new Set(["heroes", "abilities"]);
  for (const scope of scopes) {
    if (
      scope === "map" ||
      scope === "units" ||
      scope === "items" ||
      scope === "changes"
    )
      modules.add(scope);
    if (scope === "attributes")
      for (const name of [
        "attributes",
        "heroes",
        "abilities",
        "units",
        "items",
      ])
        modules.add(name);
  }
  return allWarmRoutes.filter((route) => modules.has(route.split("/")[0]));
}

/** Publication exercises the selected fixture journeys before the real-data journeys. */
export function publicationPlan(plan, fixtureOnly = false) {
  if (fixtureOnly) return plan;
  return {
    ...plan,
    tasks: plan.tasks.flatMap((task) =>
      task.id === "journeys"
        ? [
            {
              ...task,
              id: "journeys-fixture",
              reason: "发布前核对CI小样例路径；随后仍验证真实数据",
              args: [...task.args, "--fixture"],
            },
            task,
          ]
        : [task],
    ),
  };
}

export function executionPlan(plan, { lane, shard, browserTask } = {}) {
  if (
    browserTask &&
    (lane !== "browser" || !["journeys", "e2e", "visual"].includes(browserTask))
  )
    throw new Error(
      "--browser-task requires browser lane and journeys, e2e or visual.",
    );
  if (
    lane &&
    !["core", "browser", "static", "runtime", "unit", "workbench"].includes(
      lane,
    )
  )
    throw new Error("Invalid check lane.");
  if (
    shard &&
    (lane !== "browser" ||
      !/^[1-9]\d*\/[1-9]\d*$/.test(shard) ||
      Number(shard.split("/")[0]) > Number(shard.split("/")[1]))
  )
    throw new Error("--shard requires browser lane and a valid index/total.");
  const tasks = plan.tasks
    .filter((task) => {
      switch (lane) {
        case "core":
          return task.kind !== "browser";
        case "browser":
          return task.kind === "browser";
        case "static":
          return task.kind === "static";
        case "runtime":
          return task.kind !== "static" && task.kind !== "browser";
        case "unit":
          return task.id === "unit";
        case "workbench":
          return task.id === "journeys";
        default:
          return true;
      }
    })
    .filter((task) => !browserTask || task.id === browserTask)
    .map((task) =>
      shard
        ? {
            ...task,
            args: [...task.args, `--shard=${shard}`, "--fully-parallel"],
          }
        : task,
    );
  return {
    ...plan,
    tasks,
    browser: tasks.some((task) => task.kind === "browser"),
    database: tasks.some((task) =>
      ["browser", "database", "build"].includes(task.kind),
    ),
    summary: `${tasks.length} 项检查${lane ? `；执行通道 ${lane}${shard ? ` ${shard}` : ""}` : ""}`,
  };
}

export function parseArguments(args) {
  const result = {
    retryFailed: undefined,
    base: undefined,
    lane: undefined,
    shard: undefined,
    browserTask: undefined,
    files: undefined,
    plan: false,
    json: false,
    force: false,
    watch: false,
    publication: false,
    extended: false,
  };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--retry-failed") {
      result.retryFailed = args[++index];
      if (!result.retryFailed)
        throw new Error("--retry-failed requires a check receipt path.");
    } else if (arg === "--base") {
      result.base = args[++index];
      if (!result.base) throw new Error("--base requires a Git revision.");
    } else if (arg === "--browser-task") {
      result.browserTask = args[++index];
      if (!result.browserTask)
        throw new Error("--browser-task requires a value.");
    } else if (arg === "--lane" || arg === "--shard") {
      result[arg.slice(2)] = args[++index];
      if (!result[arg.slice(2)]) throw new Error(`${arg} requires a value.`);
    } else if (arg === "--files") {
      result.files = [];
      while (args[index + 1] && !args[index + 1].startsWith("--"))
        result.files.push(args[++index]);
      if (!result.files.length)
        throw new Error("--files requires at least one path.");
    } else if (
      [
        "--plan",
        "--json",
        "--force",
        "--watch",
        "--publication",
        "--extended",
      ].includes(arg)
    )
      result[arg.slice(2)] = true;
    else throw new Error(`Unknown check option: ${arg}`);
  }
  if (
    result.retryFailed &&
    (result.base ||
      result.files ||
      result.lane ||
      result.shard ||
      result.browserTask ||
      result.watch ||
      result.extended ||
      result.publication)
  )
    throw new Error(
      "--retry-failed cannot be combined with scope, lane, extended, publication or watch options.",
    );
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const options = parseArguments(process.argv.slice(2));
  console.log(
    JSON.stringify(
      createPlan(options.files ?? changedFiles(options.base), options),
      null,
      2,
    ),
  );
}
