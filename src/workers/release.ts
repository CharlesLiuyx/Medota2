import { parseArgs } from "node:util";
import { spawn } from "node:child_process";
import { loadLocalEnv } from "@/config/env";
import { normalizeNodePath } from "@/development/command";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { access, cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { relative, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  acquireLock,
  fingerprint,
  readJson,
  run,
  writeJson,
} from "@/development/runtime";
import { withTestEnvironment } from "@/development/test-environment";
import {
  automaticStorageCleanup,
  managedStoragePath,
} from "@/development/storage";
import {
  assertStandaloneBoundary,
  copyStandalone,
} from "../../scripts/development/build-output.mjs";

const retainedArtifacts: string[] = [];

async function main(): Promise<void> {
  // Match push/check preparation before hashing the environment. The build and
  // smoke still receive the same isolated fixture overrides below.
  loadLocalEnv();
  const { values } = parseArgs({
    options: {
      "build-only": { type: "boolean" },
      benchmark: { type: "string" },
    },
  });
  const bundler = values.benchmark ?? "turbopack";
  if (bundler !== "turbopack" && bundler !== "webpack")
    throw new Error("--benchmark requires turbopack or webpack");
  const coldSetting = process.env.MEDOTA2_RELEASE_COLD;
  if (coldSetting !== undefined && !["0", "1"].includes(coldSetting))
    throw new Error("MEDOTA2_RELEASE_COLD must be 0 or 1.");
  const cold = coldSetting === "1";
  const release = await acquireLock("release");
  let pendingManifest: string | undefined;
  let artifactKey: string | undefined;
  try {
    const inputs = [
      "src",
      "public",
      "drizzle",
      ".nvmrc",
      "package.json",
      "pnpm-workspace.yaml",
      "pnpm-lock.yaml",
      "next.config.ts",
      "tsconfig.json",
      "tsconfig.check.json",
      "postcss.config.mjs",
      "scripts/development/build-output.mjs",
      ".env",
      ".env.local",
      ".env.production",
      ".env.production.local",
    ];
    const input = await fingerprint(inputs);
    const key = createHash("sha256")
      .update(
        JSON.stringify({
          input,
          bundler,
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          environment: Object.entries(process.env)
            .filter(
              ([name]) =>
                name !== "MEDOTA2_RELEASE_COLD" &&
                /^(CI$|NODE_|NEXT_|MEDOTA2_)/.test(name),
            )
            .map(([name, value]) => [
              name,
              name === "NODE_PATH" ? normalizeNodePath(value) : value,
            ])
            .sort(),
        }),
      )
      .digest("hex");
    const root = resolve(".medota2/releases", key);
    retainedArtifacts.push(root);
    const dist = resolve(".next-release");
    const artifact = resolve(root, "app");
    const manifestPath = resolve(root, "manifest.json");
    const previous = await readJson<{ status: string }>(manifestPath);
    if (
      !values.benchmark &&
      !cold &&
      previous?.status === "passed" &&
      (await access(resolve(artifact, ".next-release/BUILD_ID"))
        .then(() => true)
        .catch(() => false))
    ) {
      console.log(`Reusing checked Web artifact: ${root}`);
      return;
    }
    if (cold) {
      // The release lock protects this fixed production directory from other
      // builders. Removing it also discards Next's incremental compiler cache.
      await rm(dist, { recursive: true, force: true });
      console.log(
        "Cold Web build: artifact reuse disabled; .next-release cleared.",
      );
    }
    pendingManifest = manifestPath;
    artifactKey = key;
    await writeJson(manifestPath, {
      schemaVersion: 1,
      status: "running",
      cold,
      unit: "web",
      key,
      pid: process.pid,
      startedAt: new Date().toISOString(),
    });
    await withTestEnvironment(
      async (env) => {
        const config = resolve(root, "tsconfig.json");
        const prefix = relative(root, process.cwd());
        await writeJson(config, {
          extends: `${prefix}/tsconfig.json`,
          include: [
            `${prefix}/next-env.d.ts`,
            `${prefix}/src/**/*.ts`,
            `${prefix}/src/**/*.tsx`,
            `${prefix}/.next-release/types/**/*.ts`,
          ],
          exclude: [`${prefix}/node_modules`],
        });
        const buildEnv = {
          ...env,
          MEDOTA2_PROCESS_ROLE: "web",
          MEDOTA2_NEXT_TSCONFIG: relative(process.cwd(), config),
          NEXT_DIST_DIR: relative(process.cwd(), dist),
          MEDOTA2_WORKBENCH: "0",
          // The standalone smoke uses synthetic Catalog data, not local maps.
          // Empty values also prevent Next's dotenv loader from restoring them.
          DOTA_MAP_COLLECTION_PATH: "",
          DOTA_MAP_DATA_PATH: "",
          NEXT_TELEMETRY_DISABLED: "1",
        };
        const started = performance.now();
        await run("pnpm", ["exec", "next", "build", `--${bundler}`], buildEnv);
        const buildMs = Math.round(performance.now() - started);
        // Standalone tracing can include dotenv files. The release artifact must
        // receive runtime configuration at deployment, never package local secrets.
        const standalone = resolve(dist, "standalone");
        await removeDotEnv(standalone);
        await assertStandaloneBoundary(standalone, ".next-release");
        await rm(artifact, { recursive: true, force: true });
        await copyStandalone(standalone, artifact);
        await cp(
          resolve(dist, "static"),
          resolve(artifact, ".next-release/static"),
          { recursive: true },
        );
        if (
          await access("public")
            .then(() => true)
            .catch(() => false)
        )
          await cp("public", resolve(artifact, "public"), { recursive: true });
        await cp("drizzle", resolve(artifact, "drizzle"), { recursive: true });
        await removeDotEnv(artifact);
        if (
          await access(resolve(artifact, ".medota2"))
            .then(() => true)
            .catch(() => false)
        )
          throw new Error(
            "Standalone artifact unexpectedly contains local state.",
          );
        // A child of the checkout can accidentally import the developer's node_modules.
        const smokeRoot = await mkdtemp(
          resolve(tmpdir(), "medota2-standalone-"),
        );
        try {
          await cp(artifact, smokeRoot, { recursive: true, dereference: true });
          const smokeState = resolve(smokeRoot, ".medota2/runtime");
          await mkdir(smokeState, { recursive: true, mode: 0o700 });
          for (const file of [
            "environment-identities.v1.json",
            "database-credentials.v1.json",
          ]) {
            await cp(
              resolve(env.MEDOTA2_STATE_DIRECTORY!, file),
              resolve(smokeState, file),
            );
          }
          const port = await availablePort();
          const child = spawn(
            process.execPath,
            [resolve(smokeRoot, "server.js")],
            {
              cwd: smokeRoot,
              env: {
                ...buildEnv,
                NODE_PATH: "",
                MEDOTA2_STATE_DIRECTORY: ".medota2/runtime",
                PORT: String(port),
                HOSTNAME: "127.0.0.1",
              },
              stdio: "inherit",
            },
          );
          let exited = false;
          child.once("error", () => {
            exited = true;
          });
          child.once("close", () => {
            exited = true;
          });
          const stop = () => child.kill("SIGTERM");
          process.once("SIGINT", stop);
          process.once("SIGTERM", stop);
          try {
            const deadline = Date.now() + 45_000;
            let healthy = false;
            while (!exited && Date.now() < deadline) {
              const response = await fetch(
                `http://127.0.0.1:${port}/api/catalog/heroes?q=antimage`,
                { signal: AbortSignal.timeout(2000) },
              ).catch(() => null);
              if (response && response.status >= 500)
                throw new Error(
                  `Standalone Catalog API failed (${response.status}); see the server error above.`,
                );
              healthy =
                !!response?.ok &&
                response.headers.get("x-medota2-environment-verification") ===
                  "verified";
              if (healthy) break;
              await delay(300);
            }
            if (!healthy)
              throw new Error(
                "The production Web artifact did not pass its database-backed startup check.",
              );
            const page = await fetch(`http://127.0.0.1:${port}/heroes`);
            const html = await page.text();
            if (!page.ok) throw new Error("Standalone page failed.");
            const assetPaths = [
              ...html.matchAll(/(?:src|href)="([^"]*\/_next\/[^"]+)"/g),
            ].map((match) => match[1]);
            if (!assetPaths.length)
              throw new Error("Standalone page has no generated assets.");
            for (const path of assetPaths.slice(0, 3)) {
              if (!(await fetch(new URL(path, `http://127.0.0.1:${port}`))).ok)
                throw new Error("Standalone static asset is missing.");
            }
            for (const developmentPath of [
              "/api/development",
              "/api/development/database",
              "/dev/database",
            ]) {
              const developmentApi = await fetch(
                `http://127.0.0.1:${port}${developmentPath}`,
              );
              if (developmentApi.status !== 404)
                throw new Error(
                  `Production development endpoint ${developmentPath} returned ${developmentApi.status}; expected 404.`,
                );
            }
          } finally {
            child.kill("SIGTERM");
            process.off("SIGINT", stop);
            process.off("SIGTERM", stop);
            if (!exited)
              await new Promise<void>((accept) =>
                child.once("close", () => accept()),
              );
          }
        } finally {
          await rm(smokeRoot, { recursive: true, force: true });
        }
        if (input !== (await fingerprint(inputs)))
          throw new Error(
            "Source or configuration changed during build; the artifact is stale.",
          );
        await writeJson(manifestPath, {
          schemaVersion: 1,
          status: "passed",
          cold,
          pid: process.pid,
          unit: "web",
          key,
          input,
          bundler,
          buildMs,
          builtAt: new Date().toISOString(),
          node: process.version,
          platform: process.platform,
          architecture: process.arch,
          smoke:
            "standalone Web, verified Catalog API, static assets and disabled development API",
          artifact: "app",
          deployment: "not-configured",
        });
        // The checked app/ is the retained artifact; standalone is a second copy.
        // Keep the compiler cache and next-start output for subsequent builds.
        if (!process.env.CI && process.env.MEDOTA2_AUTO_CLEANUP !== "0") {
          const pinned = await Promise.all(
            [dist, standalone].map((path) =>
              access(resolve(path, ".keep"))
                .then(() => true)
                .catch(() => false),
            ),
          );
          if (!pinned.some(Boolean)) {
            await rm(
              await managedStoragePath(
                process.cwd(),
                ".next-release/standalone",
              ),
              { recursive: true, force: true },
            ).catch((error) =>
              console.warn("Standalone copy cleanup deferred:", String(error)),
            );
          }
        }
        console.log(
          `Checked Web artifact: ${root}\nDeployment target is not configured; no remote publication was performed.`,
        );
      },
      { seed: true },
    ).catch(async (error: unknown) => {
      // A failed check must not leave another full copy of the build behind.
      await rm(artifact, { recursive: true, force: true });
      throw error;
    });
    pendingManifest = undefined;
  } catch (error) {
    if (pendingManifest)
      await writeJson(pendingManifest, {
        schemaVersion: 1,
        status: "failed",
        unit: "web",
        key: artifactKey,
        pid: process.pid,
        finishedAt: new Date().toISOString(),
      });
    throw error;
  } finally {
    await release();
  }
}
async function availablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", accept);
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No build smoke port.");
  await new Promise<void>((accept, reject) =>
    server.close((error) => (error ? reject(error) : accept())),
  );
  return address.port;
}
async function removeDotEnv(root: string): Promise<void> {
  for (const entry of await readdir(root, { withFileTypes: true }).catch(
    () => [],
  )) {
    const path = resolve(root, entry.name);
    if (!entry.isDirectory() && /^\.env(?:\.|$)/.test(entry.name))
      await rm(path);
    else if (entry.isDirectory()) await removeDotEnv(path);
  }
}
main()
  .finally(() => automaticStorageCleanup("releases", retainedArtifacts))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
