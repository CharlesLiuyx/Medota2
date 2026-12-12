import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const cli = resolve("scripts/development/sync.mjs");
const lock = (id: string) => ({
  commit: id.repeat(40),
  snapshotId: id.repeat(64),
  manifestSha256: id.repeat(64),
});

function fixture(run: (tools: ReturnType<typeof setup>) => void) {
  const root = mkdtempSync(join(tmpdir(), "medota2 sync "));
  try {
    run(setup(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function setup(root: string) {
  const source = join(root, "producer");
  const local = join(root, "consumer");
  const baseEnv = { ...process.env };
  for (const key of Object.keys(baseEnv))
    if (/^GIT_/i.test(key)) delete baseEnv[key];
  const env = {
    ...baseEnv,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: devNull,
    GIT_ALLOW_PROTOCOL: "file",
    GIT_AUTHOR_NAME: "Sync Test",
    GIT_AUTHOR_EMAIL: "sync@example.invalid",
    GIT_COMMITTER_NAME: "Sync Test",
    GIT_COMMITTER_EMAIL: "sync@example.invalid",
    npm_execpath: join(root, "install.cjs"),
  };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, {
      cwd,
      env,
      encoding: "utf8",
      windowsHide: true,
    }).trim();
  const commit = (cwd: string, id: string) => {
    writeFileSync(join(cwd, "dev-data.lock.json"), JSON.stringify(lock(id)));
    git(cwd, "add", ".");
    git(cwd, "commit", "-qm", id);
    return git(cwd, "rev-parse", "HEAD");
  };
  git(root, "init", "-q", "-b", "main", source);
  mkdirSync(join(source, "src/workers"), { recursive: true });
  writeFileSync(join(source, ".gitignore"), "node_modules/\n");
  // Exercise the real CLI and Git with local stand-ins for install and data apply.
  writeFileSync(
    join(source, "src/workers/data-sync.ts"),
    "console.log('DATA', ...process.argv.slice(2))",
  );
  writeFileSync(
    env.npm_execpath,
    "console.log('PNPM', ...process.argv.slice(2))",
  );
  const initial = commit(source, "a");
  git(root, "clone", "-q", source, local);
  // Node 22 needs the actual loader even when the worker contains plain JS.
  mkdirSync(join(local, "node_modules"), { recursive: true });
  symlinkSync(
    realpathSync("node_modules/tsx"),
    join(local, "node_modules/tsx"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const sync = (...args: string[]) => {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: local,
      env,
      encoding: "utf8",
      windowsHide: true,
      timeout: 20_000,
    });
    if (result.error) throw result.error;
    return result;
  };
  const plan = (...args: string[]) => {
    const result = sync("--plan", ...args);
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout);
  };
  const blocked = (reason: string, ...args: string[]) => {
    const result = sync(...args);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(reason);
    expect(result.stdout).not.toMatch(/PNPM|DATA/);
  };
  return {
    source,
    local,
    initial,
    git,
    commit,
    sync,
    plan,
    blocked,
    installer: env.npm_execpath,
  };
}

it("plans offline, binds the fetched handoff to a full SHA and restarts only on a code change", () => {
  fixture(({ source, local, initial, git, commit, plan, blocked, sync }) => {
    git(local, "branch", "-m", "consumer");
    const next = commit(source, "b");
    expect(plan()).toMatchObject({
      branch: "consumer",
      head: initial,
      dirty: false,
      upstream: "origin/main",
      target: initial,
      remoteFresh: false,
      ahead: 0,
      behind: 0,
      blockers: [],
    });
    blocked("--expect", "--expect", initial);
    expect(git(local, "rev-parse", "HEAD")).toBe(initial);
    expect(plan("--expect", next)).toMatchObject({
      head: initial,
      target: next,
      expected: next,
      currentLock: lock("a"),
      targetLock: lock("b"),
      ahead: 0,
      behind: 1,
      blockers: [],
    });
    const applied = sync("--", "--expect", next);
    expect(applied.status, applied.stderr).toBe(0);
    expect(git(local, "rev-parse", "HEAD")).toBe(next);
    expect(applied.stdout).toContain("PNPM install --frozen-lockfile");
    expect(applied.stdout).toContain(
      "DATA apply --backup-local --restart-workbench",
    );
    const repeated = sync();
    expect(repeated.status, repeated.stderr).toBe(0);
    expect(repeated.stdout).toContain("DATA apply --backup-local");
    expect(repeated.stdout).not.toContain("--restart-workbench");

    git(source, "rm", "-q", "dev-data.lock.json");
    git(source, "commit", "-qm", "missing lock");
    blocked("dev-data.lock.json");
    expect(plan()).toMatchObject({ head: next, targetLock: null });
  });
}, 30_000);

it("protects local work, detached HEAD, branches without upstream and divergent commits", () => {
  fixture(({ source, local, git, commit, blocked, plan }) => {
    blocked("--expect", "--expect", "abc");
    blocked("--bogus", "--bogus");
    git(local, "checkout", "-q", "--detach");
    blocked("HEAD 已分离");
    git(local, "checkout", "-qb", "topic");
    blocked("没有可用的上游");
    git(local, "checkout", "-q", "main");
    writeFileSync(join(local, "concurrent.txt"), "other session");
    expect(plan().dirty).toBe(true);
    blocked("未提交改动");
    const localCommit = commit(local, "c");
    blocked("领先上游");
    commit(source, "d");
    blocked("已分叉");
    expect(plan()).toMatchObject({ head: localCommit, ahead: 1, behind: 1 });
  });
}, 30_000);

it("stops before applying data when another edit arrives during install", () => {
  fixture(({ installer, sync }) => {
    writeFileSync(
      installer,
      "require('node:fs').writeFileSync('dev-data.lock.json', '{}')",
    );
    const result = sync();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("未提交改动");
    expect(result.stdout).not.toContain("DATA");
  });
}, 30_000);

it("blocks a local data lock hidden from Git status", () => {
  fixture(({ local, git, plan, blocked }) => {
    git(local, "update-index", "--skip-worktree", "dev-data.lock.json");
    writeFileSync(join(local, "dev-data.lock.json"), JSON.stringify(lock("b")));
    expect(plan()).toMatchObject({
      dirty: false,
      currentLock: lock("a"),
      blockers: [expect.stringContaining("与当前提交不一致")],
    });
    blocked("与当前提交不一致");
  });
}, 30_000);

it("refuses an unfinished merge even when the files and index are clean", () => {
  fixture(({ source, local, git, plan, blocked }) => {
    git(source, "commit", "--allow-empty", "-qm", "no file changes");
    git(local, "fetch", "-q", "origin");
    git(local, "merge", "--no-commit", "--no-ff", "origin/main");
    expect(plan().dirty).toBe(false);
    blocked("MERGE_HEAD");
  });
}, 30_000);
