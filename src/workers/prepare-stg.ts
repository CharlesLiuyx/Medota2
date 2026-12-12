import { acquireLock, run } from "@/development/runtime";
import { getStgDataSource, stgEnvironment } from "@/development/stg";
import { visibleCatalogs } from "@/server/catalog-visibility";
import { openVerifiedDatabase } from "@/server/environment/contract";
import {
  persistentDataStackIsProvisioned,
  provisionDataStack,
  startPersistentDataStack,
} from "@/server/environment/data-stack-lifecycle";

async function hasCatalog() {
  const db = await openVerifiedDatabase({ role: "web", operation: "read" });
  try {
    return Boolean(
      (
        await db.query(`${visibleCatalogs(db.identity.environment)}
      SELECT id FROM visible_catalogs WHERE is_current`)
      ).rowCount,
    );
  } finally {
    await db.end();
  }
}

async function main() {
  const source = getStgDataSource();
  Object.assign(process.env, stgEnvironment(source), {
    MEDOTA2_PROCESS_ROLE: "control",
  });
  const release = await acquireLock(`${source}-database`);
  try {
    if (persistentDataStackIsProvisioned())
      await startPersistentDataStack(source);
    else
      await provisionDataStack({
        environment: source,
        onProgress: console.log,
      });
    const migration = { ...process.env, MEDOTA2_PROCESS_ROLE: "migration" };
    const execute = (args: string[], env: NodeJS.ProcessEnv) =>
      run("pnpm", ["exec", "tsx", ...args], env);
    await execute(["src/workers/migrate.ts"], migration);
    if (await hasCatalog()) return;
    if (source === "development")
      await execute(
        ["tests/helpers/seed-test-database.ts", "--if-empty"],
        migration,
      );
    else
      await execute(["src/workers/import-catalog.ts"], {
        ...process.env,
        MEDOTA2_PROCESS_ROLE: "worker",
      });
    if (!(await hasCatalog()))
      throw new Error("stg 缺少可用的游戏数据，请检查来源与导入结果。");
  } finally {
    await release();
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
