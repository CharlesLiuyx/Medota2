import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { openVerifiedDatabase } from "@/server/environment/contract";
import { assertMigrations } from "./data-sync/database";
import { inspectSyncStatus } from "./data-sync/status";
import { getStgDataSource, stgEnvironment } from "./stg";
import { auditStorage } from "./storage-audit";

type Report = (
  id: string,
  ok: boolean,
  detail: string,
  action?: string,
) => void;

export async function diagnose(report: Report, deep: boolean) {
  // Playwright's headless shell may be installed without the full browser.
  try {
    const browser = await chromium.launch({ headless: true, timeout: 8000 });
    try {
      report("chromium", true, browser.version());
    } finally {
      await browser.close();
    }
  } catch {
    report(
      "chromium",
      false,
      "无法启动浏览器",
      "pnpm exec playwright install chromium",
    );
  }
  try {
    Object.assign(process.env, stgEnvironment(getStgDataSource()), {
      MEDOTA2_PROCESS_ROLE: "web",
      MEDOTA2_WORKBENCH: "0",
    });
    const db = await openVerifiedDatabase({ role: "web", operation: "read" });
    try {
      const { stdout } = await promisify(execFile)(
        "docker",
        ["compose", "-f", "docker/postgres.yml", "config", "--images"],
        {
          env: { ...process.env, MEDOTA2_POSTGRES_PORT: "5432" },
          timeout: 5000,
        },
      );
      const expected = stdout.trim().match(/^postgres:([0-9.]+)-/)?.[1];
      const { rows } = await db.query<{ version: string }>(
        "SELECT current_setting('server_version') AS version",
      );
      const version = rows[0].version.split(" ")[0];
      report(
        "postgres",
        version === expected,
        `${version} · ${db.identity.environment}`,
        `核对 ${stdout.trim()} 版本和备份后按手册升级`,
      );
      try {
        await db.readSnapshot(assertMigrations);
        report("migrations", true, "已核对迁移清单和校验和");
      } catch {
        report(
          "migrations",
          false,
          "迁移记录无法核实",
          "检查 drizzle 和当前数据库的迁移记录",
        );
      }
    } finally {
      await db.end();
    }
  } catch {
    report(
      "postgres",
      false,
      "无法核实开发库身份或版本",
      "检查 Docker 和工作区配置，运行 pnpm dev",
    );
  }
  if (!deep) return;
  try {
    const { target, state } = await inspectSyncStatus();
    report(
      "snapshot",
      state === "in-sync" || state === "code-modified",
      `${target?.snapshotId.slice(0, 12) ?? "—"} · ${state}`,
      "pnpm data:status",
    );
  } catch {
    report("snapshot", false, "无法核对数据", "pnpm data:status");
  }
  try {
    const audit = await auditStorage();
    const warnings = audit.entries.filter((entry) => entry.warning);
    report(
      "storage",
      !warnings.length,
      `${(audit.totalBytes / 1e9).toFixed(2)} GB · ${warnings.length} 项超预算`,
      "pnpm storage:audit --summary",
    );
  } catch {
    report("storage", false, "读取失败", "pnpm storage:audit --summary");
  }
}
