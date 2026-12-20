import { cp, readdir, readFile, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

const slash = (path) => path.replaceAll("\\", "/");

/** Keep the active build's runtime files, including builds under .medota2. */
export function isLocalBuildPath(file, dist) {
  file = slash(file).replace(/^\.\//u, "");
  dist = slash(dist).replace(/^\.\//u, "").replace(/\/$/u, "");
  if (file === dist) return false;
  if (file.startsWith(`${dist}/`)) {
    const child = file.slice(dist.length + 1).split("/")[0];
    return child === "cache" || child === "standalone" || child === "dev";
  }
  const root = file.split("/")[0];
  return (
    root === ".medota2" ||
    root === ".git" ||
    root === ".cache" ||
    root.startsWith(".next") ||
    /^\.env(?:\.|$)/u.test(root) ||
    ["output", "coverage", "playwright-report", "test-results"].includes(root)
  );
}

// Turbopack hashes are parallel to files. A symlink stores a file index
// followed by its target and, optionally, the target root's index.
function pruneTraceList(list, directory, projectDir, dist) {
  const kept = new Map();
  const files = list.files.filter((dependency, index) => {
    const path = relative(projectDir, resolve(directory, dependency));
    if (isLocalBuildPath(path, dist)) return false;
    kept.set(index, kept.size);
    return true;
  });
  const removed = list.files.length - files.length;
  if (!removed) return 0;
  if (list.fileHashes) {
    if (list.fileHashes.length !== list.files.length)
      throw new Error("Turbopack file hashes do not match the traced files.");
    list.fileHashes = list.fileHashes.filter((_, index) => kept.has(index));
  }
  if (list.symlinks)
    list.symlinks = list.symlinks
      .filter(([index]) => kept.has(index))
      .map(([index, ...target]) => [kept.get(index), ...target]);
  list.files = files;
  return removed;
}

/** Guard native Windows paths independently of upstream glob matching. */
export async function pruneBuildTraces({ projectDir, distDir }) {
  const dist = slash(relative(projectDir, distDir));
  let traces = 0;
  let removed = 0;
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (
        directory === distDir &&
        ["cache", "standalone", "dev"].includes(entry.name)
      )
        continue;
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile() && entry.name.endsWith(".nft.json")) {
        const trace = JSON.parse(await readFile(file, "utf8"));
        let count = pruneTraceList(trace, directory, projectDir, dist);
        for (const root of trace.additionalRoots ?? [])
          count += pruneTraceList(
            root,
            resolve(directory, root.path),
            projectDir,
            dist,
          );
        traces++;
        removed += count;
        if (count) await writeFile(file, JSON.stringify(trace));
      }
    }
  }
  await visit(distDir);
  return { traces, removed };
}

/** Reject local state before creating another release copy. */
export async function assertStandaloneBoundary(standalone, dist) {
  for (const entry of await readdir(standalone, { withFileTypes: true }))
    if (isLocalBuildPath(entry.name, dist))
      throw new Error(
        `Standalone artifact contains local state: ${entry.name}`,
      );
}

// pnpm resolves transitive imports beside the real package in its virtual store.
// Dereferencing only top-level links loses that lookup path. Copy each traced
// package once as ordinary files, including on Windows without symlink rights.
export async function copyStandalone(root, output) {
  const modules = resolve(root, "node_modules");
  const store = resolve(modules, ".pnpm");
  const packages = new Map();
  async function collect(path, scope = "") {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const file = resolve(path, entry.name);
      if (entry.name.startsWith("@") && !scope) {
        await collect(file, entry.name + "/");
        continue;
      }
      const name = scope + entry.name;
      if (packages.has(name))
        throw new Error(`Cannot flatten multiple traced versions of ${name}`);
      packages.set(name, file);
    }
  }
  await collect(modules);
  const entries = await readdir(store, { withFileTypes: true }).catch(
    (error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== "node_modules")
      await collect(resolve(store, entry.name, "node_modules"));
  }
  await cp(root, output, {
    recursive: true,
    dereference: true,
    filter: (path) => path !== modules,
  });
  for (const [name, source] of packages)
    await cp(source, resolve(output, "node_modules", name), {
      recursive: true,
      dereference: true,
    });
}

/** @type {import('next').NextAdapter} */
const adapter = {
  name: "medota2-build-output",
  async onBuildComplete(context) {
    const result = await pruneBuildTraces(context);
    console.log(
      `Build output: excluded ${result.removed} local-state references from ${result.traces} traces.`,
    );
  },
};

export default adapter;
