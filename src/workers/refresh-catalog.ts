import { prepareMapCandidates } from "@/importers/dota-map/map-candidates";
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

  let existing: { id: string; units: boolean; items: boolean } | undefined;
  let steamHash: string | undefined;
  let portraitCommit: string | null = null;
  try {
    const active = await pool.query<{
      id: string;
      units: boolean;
      items: boolean;
      source_commit: string;
      steam_hash: string;
      portrait_commit: string | null;
    }>(
      `${visibleCatalogs(pool.identity.environment)} SELECT v.id, v.commit AS source_commit,
       (SELECT raw_sha256 FROM source_snapshot_files WHERE source_snapshot_id=v.source_snapshot_id AND source_path='steam.inf') AS steam_hash,
       (SELECT u.provenance->'images'->>'portraitCommit' FROM unit_asset_heads uh JOIN unit_asset_dataset_versions u ON u.id=uh.dataset_version_id WHERE uh.catalog_dataset_version_id=v.id) AS portrait_commit, EXISTS (SELECT 1 FROM item_asset_heads i WHERE i.catalog_dataset_version_id=v.id) AS items,
       EXISTS (SELECT 1 FROM unit_asset_heads u WHERE u.catalog_dataset_version_id=v.id) AS units FROM visible_catalogs v WHERE v.is_current`,
    );
    portraitCommit = active.rows[0]?.portrait_commit ?? null;
    if (active.rows[0]?.source_commit === commit) existing = active.rows[0];
    if (existing) steamHash = active.rows[0].steam_hash;
  } finally {
    await pool.end();
  }

  const run = async (worker: string, args: string[]) => {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ["--import", "tsx", worker, ...args],
      { cwd: process.cwd(), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    return stdout;
  };
  let catalogId = existing?.id;
  let importedPurposes: { ready: boolean; command: string } | undefined;
  if (!catalogId) {
    const locked = await createCatalogSourceLock(commit);
    steamHash = locked.lock.files.find((f) => f.path === "steam.inf")?.sha256;
    const imported = JSON.parse(
      await run("src/workers/import-catalog.ts", ["--lock", locked.path]),
    ) as {
      catalogVersionId: string;
      available: boolean;
      abilityPurposes?: { ready: boolean; command: string };
    };
    if (!imported.available) throw new Error("Catalog failed validation.");
    catalogId = imported.catalogVersionId;
    importedPurposes = imported.abilityPurposes;
  }
  const portraitIndex = process.argv.indexOf("--portrait-commit");
  if (portraitIndex >= 0)
    portraitCommit = process.argv[portraitIndex + 1] ?? null;
  // A unit acquisition failure must not prevent a complete item attempt.
  const failures: string[] = [];
  const prepare = async (worker: string, args: string[]) => {
    try {
      await run(worker, args);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  };
  if (!existing?.units)
    await prepare("src/workers/import-unit-assets.ts", [
      "--catalog-version",
      catalogId,
      "--reuse-portraits",
      ...(portraitCommit ? ["--portrait-commit", portraitCommit] : []),
    ]);
  if (!existing?.items)
    await prepare("src/workers/import-item-assets.ts", [
      "--catalog-version",
      catalogId,
    ]);
  try {
    if (!steamHash) throw Error("Missing pinned steam.inf identity");
    await prepareMapCandidates(commit, steamHash, run);
  } catch (error) {
    failures.push(String(error));
  }
  // Recheck even on no_change. Independent asset and map attempts finish first.
  if (!importedPurposes)
    await prepare("src/workers/review-ability-purposes.ts", [
      "--candidate",
      catalogId,
      "--require-reviewed",
    ]);
  else if (!importedPurposes.ready)
    failures.push(`技能作用尚未通过版本复核。运行 ${importedPurposes.command}`);
  if (failures.length) throw new Error(failures.join("\n"));
  await notifyCatalogEvent({
    status: existing?.items && existing.units ? "no_change" : "succeeded",
    commit,
  });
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
