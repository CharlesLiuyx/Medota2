import { visibleCatalogs } from "@/server/catalog-visibility";
import { publishesOnImport } from "@/domain/environment";
import { getEnvironmentDeclaration } from "@/config/env";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  createCatalogSourceLock,
  discoverRemoteCommit,
  getCatalogSourceConfig,
} from "@/importers/catalog-source-lock";
import { notifyCatalogEvent } from "./catalog-notifications";
import { prepareWorker } from "./worker-utils";

const execFileAsync = promisify(execFile);

async function main(): Promise<void> {
  if (!publishesOnImport(getEnvironmentDeclaration().environment))
    throw new Error("Catalog refresh requires stg.");
  const config = await getCatalogSourceConfig();
  const commit = await discoverRemoteCommit(config.remoteUrl);
  const { pool } = await prepareWorker("read");

  let portraitCommit: string | null = null;
  try {
    const active = await pool.query<{
      id: string;
      has_assets: boolean;
      source_commit: string;
      portrait_commit: string | null;
    }>(
      `${visibleCatalogs(pool.identity.environment)} SELECT v.id, v.commit AS source_commit,
       (SELECT u.provenance->'images'->>'portraitCommit' FROM unit_asset_heads uh JOIN unit_asset_dataset_versions u ON u.id=uh.dataset_version_id WHERE uh.catalog_dataset_version_id=v.id) AS portrait_commit, EXISTS (SELECT 1 FROM item_asset_dataset_versions i WHERE i.catalog_dataset_version_id=v.id) AND EXISTS (SELECT 1 FROM unit_asset_heads u WHERE u.catalog_dataset_version_id=v.id) AS has_assets FROM visible_catalogs v WHERE v.is_current`,
    );
    portraitCommit = active.rows[0]?.portrait_commit ?? null;
    if (active.rows[0]?.source_commit === commit && active.rows[0].has_assets) {
      await notifyCatalogEvent({ status: "no_change", commit });
      return;
    }
  } finally {
    await pool.end();
  }

  const locked = await createCatalogSourceLock(commit);
  const run = async (worker: string, args: string[]) => {
    const { stdout, stderr } = await execFileAsync(
      "pnpm",
      ["exec", "tsx", worker, ...args],
      { cwd: process.cwd(), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    return stdout;
  };
  const imported = JSON.parse(
    await run("src/workers/import-catalog.ts", ["--lock", locked.path]),
  ) as { catalogVersionId: string; available: boolean };
  if (!imported.available) throw new Error("Catalog failed validation.");
  const portraitIndex = process.argv.indexOf("--portrait-commit");
  if (portraitIndex >= 0)
    portraitCommit = process.argv[portraitIndex + 1] ?? null;
  await run("src/workers/import-unit-assets.ts", [
    "--catalog-version",
    imported.catalogVersionId,
    "--reuse-portraits",
    ...(portraitCommit ? ["--portrait-commit", portraitCommit] : []),
  ]);
  await run("src/workers/import-item-assets.ts", [
    "--catalog-version",
    imported.catalogVersionId,
  ]);
  await notifyCatalogEvent({ status: "succeeded", commit });
}

main().catch(async (error) => {
  const detail = error instanceof Error ? error.message : String(error);
  try {
    await notifyCatalogEvent({ status: "failed", detail });
  } catch (notificationError) {
    console.error(
      notificationError instanceof Error
        ? notificationError.message
        : notificationError,
    );
  }
  console.error(detail);
  process.exitCode = 1;
});
