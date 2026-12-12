import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// React #36836: the development async debugger retains unbounded previous/awaited
// ancestry for long-lived tasks. This stops ONLY that optional debug hook.
// Request AsyncLocalStorage, other async hooks, error stacks and HMR remain active.
// Keep the adaptation in memory: never rewrite installed or production modules.
const fingerprints = {
  "app-page-experimental.runtime.dev.js":
    "04de37095af585400bb6f8fcebbbcd8ea828a851b3bbfc4a6a8bc4d6063ffdae",
  "app-page-turbo-experimental.runtime.dev.js":
    "91e71f6d1aa02f9c36ef177e8d92fb168b08e8db980922c6f915b402c4ff4a22",
  "app-page-turbo.runtime.dev.js":
    "c5105b659f036294413e85d7e230f0b3224172184abc40f53b1a71cd9f43dae1",
  "app-page.runtime.dev.js":
    "990cdde481ce432f03c93580562fa58ee1982d7212355a690e5263afccbe5452",
};
const activation =
  "destroy:function(asyncId){pendingOperations.delete(asyncId)}}).enable()";
const marker = Symbol.for("medota2.react-debug-memory.v1");

/** @param {string} source @param {string} filename */
export function adaptReactDebugRuntime(source, filename) {
  const expected = fingerprints[filename];
  if (
    !expected ||
    createHash("sha256").update(source).digest("hex") !== expected ||
    source.split(activation).length !== 2
  )
    throw new Error(
      `React memory compatibility needs review for ${filename}; verify the installed Next version and rerun the memory regression before adapting it.`,
    );
  return source.replace(
    activation,
    activation.replace(".enable()", ".disable()"),
  );
}

/** Install only while Next is starting a development server. @param {string} phase */
export function installReactDebugMemoryCompat(phase) {
  if (phase !== "phase-development-server") return;
  if (globalThis[marker]) return;
  if (typeof nodeModule.registerHooks !== "function")
    throw new Error(
      "The development memory fix requires the Node version pinned in .nvmrc.",
    );
  const require = nodeModule.createRequire(import.meta.url);
  const packagePath = require.resolve("next/package.json");
  const version = JSON.parse(readFileSync(packagePath, "utf8")).version;
  if (version !== "16.5.1")
    throw new Error(
      `Review the React development memory compatibility before using Next ${version}.`,
    );
  const targets = new Map(
    Object.keys(fingerprints).map((name) => [
      pathToFileURL(
        resolve(dirname(packagePath), "dist/compiled/next-server", name),
      ).href,
      name,
    ]),
  );
  const loaded = new Set();
  nodeModule.registerHooks({
    load(url, context, nextLoad) {
      const result = nextLoad(url, context);
      const filename = targets.get(url);
      if (!filename) return result;
      const source =
        typeof result.source === "string"
          ? result.source
          : result.source
            ? Buffer.from(result.source).toString("utf8")
            : readFileSync(fileURLToPath(url), "utf8");
      const adapted = adaptReactDebugRuntime(source, filename);
      loaded.add(filename);
      return { ...result, source: adapted };
    },
  });
  globalThis[marker] = { nextVersion: version, loaded };
}
