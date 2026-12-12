import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";

const started = performance.now();
const lockPath = "dev-data.lock.json";

function run(command, args) {
  return new Promise((accept, reject) => {
    const child = spawn(command, args, { stdio: "inherit", windowsHide: true });
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? accept() : reject(new Error(`${command} failed (${code}).`)),
    );
  });
}

// The pre-install path also works without node_modules. Keep partial clones offline.
function localGit(...args) {
  const result = spawnSync("git", ["--no-optional-locks", ...args], {
    env: { ...process.env, GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1" },
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status === 1 && args.includes("--quiet")) return null;
  if (result.status !== 0)
    throw new Error(result.stderr.trim() || "Git 读取失败。");
  return result.stdout.trimEnd();
}

function checkout() {
  const ref = localGit("symbolic-ref", "--quiet", "HEAD");
  const head = localGit("rev-parse", "--verify", "--quiet", "HEAD");
  const dirty = !!localGit(
    "status",
    "--porcelain",
    "--untracked-files=normal",
    "--ignore-submodules=none",
  );
  const [upstream, remote, source, tracking] = ref
    ? localGit(
        "for-each-ref",
        "--format=%(upstream:short)%09%(upstream:remotename)%09%(upstream:remoteref)%09%(upstream)",
        ref,
      ).split("\t")
    : [];
  const blockers = [];
  if (!ref) blockers.push("HEAD 已分离，需在有上游的分支上同步。");
  else if (!upstream || !remote || !source || !tracking)
    blockers.push("当前分支没有可用的上游跟踪配置。");
  if (!head) blockers.push("当前分支没有提交。");
  if (dirty)
    blockers.push("工作区有未提交改动，请先协调保存或使用独立工作区。");
  // Git status can hide changes under skip-worktree or assume-unchanged.
  // The data worker reads the file on disk. Compare it after Git's EOL conversion.
  if (head && !dirty) {
    const blob = localGit(
      "rev-parse",
      "--verify",
      "--quiet",
      `${head}:${lockPath}`,
    );
    if (
      blob &&
      (!existsSync(lockPath) ||
        localGit("hash-object", "--", lockPath) !== blob)
    )
      blockers.push(
        `工作树中的 ${lockPath} 与当前提交不一致，请核对文件和 Git 索引标记。`,
      );
  }
  // A paused operation can leave both the index and working tree clean.
  const gitDir = localGit("rev-parse", "--absolute-git-dir");
  const pending = [
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-merge",
    "rebase-apply",
    "sequencer",
  ].find((name) => existsSync(join(gitDir, name)));
  if (pending) blockers.push(`当前工作区有未完成的 Git 操作（${pending}）。`);
  return {
    branch: ref?.slice("refs/heads/".length) ?? null,
    head,
    dirty,
    upstream: upstream || null,
    remote,
    source,
    tracking,
    blockers,
  };
}

// Only summarize committed identities. data:apply validates the full protocol.
function lockAt(sha) {
  if (!sha) return null;
  try {
    const { commit, snapshotId, manifestSha256 } = JSON.parse(
      localGit("cat-file", "blob", `${sha}:${lockPath}`),
    );
    if (
      /^[0-9a-f]{40}$/.test(commit) &&
      /^[0-9a-f]{64}$/.test(snapshotId) &&
      /^[0-9a-f]{64}$/.test(manifestSha256)
    )
      return { commit, snapshotId, manifestSha256 };
  } catch {
    // A historical commit or an offline partial clone may lack this blob.
  }
  return null;
}

function plan(state, expected) {
  const { branch, head, dirty, upstream, tracking } = state;
  const blockers = [...state.blockers];
  const target = tracking
    ? localGit("rev-parse", "--verify", "--quiet", `${tracking}^{commit}`)
    : null;
  const [ahead = null, behind = null] =
    head && target
      ? localGit("rev-list", "--left-right", "--count", `${head}...${target}`)
          .split(/\s+/)
          .map(Number)
      : [];
  const currentLock = lockAt(head);
  const targetLock = head === target ? currentLock : lockAt(target);
  if (upstream && !target) blockers.push("本地没有上游提交缓存。");
  if (ahead)
    blockers.push(
      behind
        ? "本地分支与上游已分叉，请先整合。"
        : "本地分支领先上游，请先核对交接范围。",
    );
  if (expected && target !== expected)
    blockers.push("上游提交与 --expect 指定的代码提交不符。");
  if (target && !targetLock)
    blockers.push(`无法读取目标提交的 ${lockPath} 快照身份。`);
  return {
    branch,
    head,
    dirty,
    upstream,
    target,
    ahead,
    behind,
    currentLock,
    targetLock,
    expected,
    blockers,
  };
}

function recheck(original, head) {
  const current = checkout();
  if (current.blockers.length) throw new Error(current.blockers.join("\n"));
  if (
    current.head !== head ||
    current.branch !== original.branch ||
    current.tracking !== original.tracking ||
    current.remote !== original.remote ||
    current.source !== original.source
  )
    throw new Error("同步期间分支、提交或上游配置发生变化，请重新核对。");
  return current;
}

async function main() {
  if (process.argv.slice(2).includes("--incremental")) {
    const args = process.argv
      .slice(2)
      .filter((v) => v !== "--incremental" && v !== "--");
    await run(process.execPath, [
      "--conditions=react-server",
      "--import",
      "tsx",
      "src/workers/peer-data.ts",
      "pull",
      ...args,
    ]);
    return;
  }
  const { values } = parseArgs({
    args: process.argv.slice(process.argv[2] === "--" ? 3 : 2),
    options: {
      plan: { type: "boolean" },
      expect: { type: "string", multiple: true },
    },
  });
  const expected = values.expect?.[0]?.toLowerCase() ?? null;
  if (
    values.expect &&
    (values.expect.length !== 1 || !/^[a-f0-9]{40}$/.test(expected))
  )
    throw new Error("--expect 需要一个完整的 40 位代码提交 SHA。");
  const before = checkout();
  if (values.plan) {
    const preview = { ...plan(before, expected), remoteFresh: false };
    console.log(JSON.stringify(preview, null, 2));
    return;
  }
  if (before.blockers.length) throw new Error(before.blockers.join("\n"));
  const pnpm = process.env.npm_execpath;
  if (!pnpm || !existsSync(pnpm))
    throw new Error("Run this workflow with pnpm sync.");
  await run("git", ["fetch", "--no-tags", "--", before.remote, before.source]);
  const { target, blockers } = plan(recheck(before, before.head), expected);
  if (blockers.length) throw new Error(blockers.join("\n"));
  if (target !== localGit("rev-parse", "--verify", "FETCH_HEAD^{commit}"))
    throw new Error("获取的提交与上游跟踪引用不符，请重新核对。");

  const changed = before.head !== target;
  if (changed)
    await run("git", ["merge", "--ff-only", "--no-autostash", target]);
  recheck(before, target);
  await run(process.execPath, [pnpm, "install", "--frozen-lockfile"]);
  recheck(before, target);
  await run(process.execPath, [
    "--import",
    "tsx",
    "src/workers/data-sync.ts",
    "apply",
    "--backup-local",
    ...(changed ? ["--restart-workbench"] : []),
  ]);
}
try {
  await main();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Workspace sync failed.",
  );
  process.exitCode = 1;
} finally {
  console.error(
    `[sync] total: ${((performance.now() - started) / 1000).toFixed(2)}s`,
  );
}
