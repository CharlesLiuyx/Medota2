// Keep bootstrap diagnostics usable before the first install.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs, promisify } from "node:util";

const { values } = parseArgs({
  options: {
    json: { type: "boolean" },
    deep: { type: "boolean" },
    help: { type: "boolean" },
  },
});
const read = (path) => readFileSync(path, "utf8").trim();
const pkg = JSON.parse(read("package.json"));
if (values.help) {
  const commands = [
    [
      "run doctor",
      "检查本机工具、数据库和迁移。加 --deep 核验快照和空间，加 --json 供脚本读取",
    ],
    ["tools:versions", "查看 Node、pnpm、Next.js 和 PostgreSQL 的维护版本"],
    ["dev", "启动或连接共享开发服务"],
    ["dev:restart", "配置变化后重启工作台"],
    ["dev:stop", "停止共享服务并保留业务卷"],
    ["test --files <paths...>", "运行受影响的单测"],
    ["check --plan --files <paths...>", "预览验证范围"],
    ["check --files <paths...>", "验证改动，专项诊断可加 --extended"],
    ["release --build-only", "构建并检查独立 Web 产物"],
    ["data:status", "核对当前数据与共享快照"],
    ["sync --plan", "预览本地同步条件"],
    ["storage:audit --summary", "查看磁盘用量和超预算目录"],
  ];
  console.log(
    "Medota2\n" +
      commands
        .map(([cmd, info]) => ("pnpm " + cmd).padEnd(40) + info)
        .join("\n"),
  );
  process.exit(0);
}

const checks = [];
function report(id, ok, detail, action) {
  checks.push({ id, ok, detail, ...(ok ? {} : { action }) });
}
const node = read(".nvmrc");
report(
  "node",
  process.versions.node === node,
  process.versions.node,
  `nvm use (Node ${node})`,
);
const pinned = pkg.packageManager.split("@")[1];
const pnpm = process.env.npm_config_user_agent?.match(/^pnpm\/([^ ]+)/)?.[1];
report(
  "pnpm",
  pnpm === pinned,
  pnpm ?? "未通过 pnpm 启动",
  `npm install --global pnpm@${pinned} && pnpm run doctor`,
);
const mismatches = Object.entries({
  ...pkg.dependencies,
  ...pkg.devDependencies,
})
  .filter(([name, want]) => {
    try {
      return (
        JSON.parse(read(`node_modules/${name}/package.json`)).version !== want
      );
    } catch {
      return true;
    }
  })
  .map(([name]) => name);
report(
  "dependencies",
  !mismatches.length,
  mismatches.join(", ") ||
    `Next ${pkg.dependencies.next} · React ${pkg.dependencies.react}`,
  "pnpm install --frozen-lockfile",
);
const exec = promisify(execFile);
try {
  const { stdout } = await exec(
    "docker",
    ["version", "--format", "{{.Server.Version}}"],
    { timeout: 5000 },
  );
  const compose = await exec("docker", ["compose", "version", "--short"], {
    timeout: 5000,
  });
  report("docker", true, stdout.trim() + " · Compose " + compose.stdout.trim());
} catch {
  report(
    "docker",
    false,
    "Docker 或 Compose 不可用",
    "启动 Docker 后执行 docker compose version",
  );
}
if (!mismatches.length) {
  try {
    const { tsImport } = await import("tsx/esm/api");
    const { diagnose } = await tsImport(
      "../../src/development/doctor.ts",
      import.meta.url,
    );
    await diagnose(report, Boolean(values.deep));
  } catch {
    // Configuration errors can include private paths or connection strings.
    report(
      "runtime",
      false,
      "无法加载项目环境",
      "pnpm install --frozen-lockfile",
    );
  }
}
const ok = checks.every((check) => check.ok);
if (values.json) console.log(JSON.stringify({ version: 1, ok, checks }));
else
  for (const check of checks)
    console.log(
      `${check.ok ? "✓" : "✗"} ${check.id.padEnd(14)} ${check.detail}${check.ok ? "" : " → " + check.action}`,
    );
if (!ok) process.exitCode = 1;
