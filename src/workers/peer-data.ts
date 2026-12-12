import { peerPreview } from "@/config/peer-preview";
import { parseArgs } from "node:util";
import { getStgDataSource, stgEnvironment } from "@/development/stg";
import { loadLocalEnv } from "@/config/env";
import { getWebDatabase } from "@/server/db/client";
import { acquireLock } from "@/development/runtime";
import {
  configureRepository,
  readDataLock,
  repositoryRoot,
} from "@/development/data-sync/git";
import { readSnapshot } from "@/development/data-sync/snapshot";
import { assertPrivateRemote } from "@/development/data-sync/publish";
import { getNetworkPolicy } from "@/config/network-policy";
import {
  capabilities,
  actionable,
  catalogModules,
} from "@/development/peers/catalog";
import {
  manifestSchema,
  preview,
  tasks,
  type Manifest,
} from "@/development/peers/protocol";
import { directory, load, save } from "@/development/peers/storage";
import { project, verifyModules } from "@/development/peers/projection";
import { collect } from "@/development/peers/collect";
import { exchange } from "@/development/peers/exchange";
import { digest } from "@/development/data-sync/protocol";

async function main() {
  const {
    values: v,
    positionals: [command, ...rest],
  } = parseArgs({
    allowPositionals: true,
    options: {
      plan: { type: "boolean" },
      offline: { type: "boolean" },
      cache: { type: "string" },
      client: { type: "string" },
      "native-map": { type: "string" },
      activate: { type: "boolean" },
      expect: { type: "string" },
    },
  });
  if (
    rest.length ||
    ![
      "coverage",
      "missing",
      "tasks",
      "capabilities",
      "collect",
      "pull",
      "publish",
      "preview",
    ].includes(command)
  )
    throw Error("Unknown peer command");
  if (v["native-map"] && !v.client)
    throw Error("--native-map requires --client");
  loadLocalEnv();
  Object.assign(process.env, stgEnvironment(getStgDataSource()), {
    MEDOTA2_PROCESS_ROLE: "web",
  });
  const caps = await capabilities();
  const lock = await readDataLock();
  if (command === "capabilities")
    return { ...caps, snapshot: lock?.snapshotId };
  if (!lock) throw Error("A pinned snapshot is required");
  const snapshot = lock.snapshotId,
    root = directory(snapshot);
  const release = await acquireLock("data-sync");
  try {
    const state = await load(root, snapshot);
    if (v.plan && command === "pull")
      return {
        ...preview(state.base, state.local),
        head: state.head,
        remoteFresh: false,
      };
    const { manifest: locked } = await readSnapshot(
      repositoryRoot(),
      snapshot,
      lock.manifestSha256,
    );
    const base = await catalogModules(locked);
    const validate = async (m: Manifest) => {
      if ((await readDataLock())?.snapshotId !== snapshot)
        throw Error("Data lock changed");
      if (base.summaries.some((row) => !row.locked))
        throw Error(
          "Unpublished catalog. Synchronize a complete baseline first.",
        );
      await verifyModules(root, m, base);
    };
    const current = Object.keys(state.local.modules).length
      ? state.local
      : manifestSchema.parse({ ...state.local, modules: base.modules });
    const selected = await peerPreview();
    const missing = (
      m: Manifest,
      coverage = digest(m) === selected?.content
        ? selected?.coverage
        : undefined,
    ) =>
      tasks(m, new Set())
        .filter((t) => {
          const entry = m.modules[t.key];
          return !coverage?.[entry.patch]?.[entry.kind];
        })
        .map((t) => ({
          ...t,
          local: actionable(m.modules[t.key], t, caps, v.offline),
        }));
    if (command === "collect") {
      const result = await collect(root, base, current.modules, caps, {
        ...v,
        nativeMap: v["native-map"],
      });
      const local = manifestSchema.parse({
        ...current,
        modules: result.modules,
      });
      await validate(local);
      const change = preview(state.local, local);
      if (!v.plan) await save(root, { ...state, local });
      const view =
        v.activate && !v.plan
          ? await project(root, local, base, locked)
          : undefined;
      if (result.failures.length) process.exitCode = 2;
      return {
        change,
        view,
        failures: result.failures,
        missing: missing(local, view?.coverage),
      };
    }
    if (command === "preview") {
      await validate(current);
      if (v.plan) return preview(state.base, current);
      return project(root, current, base, locked);
    }
    if (command === "publish" || command === "pull") {
      if (command === "publish" && v.plan) {
        await validate(current);
        return {
          ...preview(state.base, state.local),
          head: state.head,
          remoteFresh: false,
        };
      }
      if (v.offline || getNetworkPolicy() !== "normal")
        throw Error("Peer remote disabled");
      if (command === "publish" && !Object.keys(state.local.modules).length)
        throw Error("Run data:collect first");
      if (v.expect && digest(state.local) !== v.expect)
        throw Error("Local candidate changed");
      const remote = await configureRepository();
      await assertPrivateRemote(remote);
      const result = await exchange(root, snapshot, remote, command, validate, {
        ...current,
        modules: base.modules,
      });
      const view = v.activate
        ? await project(root, (await load(root, snapshot)).local, base, locked)
        : undefined;
      return { ...result, view };
    }
    const pending = missing(current);
    if (command === "tasks") return pending.filter((t) => t.local);
    if (command === "missing") return pending;
    return {
      snapshot,
      head: state.head,
      content: digest(current),
      pending,
      activeView: selected?.view,
      activeContent: selected?.content,
      activeIndex: selected?.index,
      activeCoverage: selected?.coverage,
      summary: base.summaries,
      modules: current.modules,
    };
  } finally {
    await release();
  }
}
main()
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if ((globalThis as { medota2WebDatabase?: unknown }).medota2WebDatabase)
      await (await getWebDatabase()).end();
  });
