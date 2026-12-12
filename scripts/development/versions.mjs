// Query public release indexes only. Never send the lockfile or local state.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

async function json(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${new URL(url).host} HTTP ${res.status}`);
  return res.json();
}

export async function versions({ node, pnpm, next, postgres }, get = json) {
  const major = (v) => v.split(".")[0];
  const [nodes, packages, framework, databases] = await Promise.all([
    get("https://nodejs.org/dist/index.json"),
    get("https://registry.npmjs.org/-/package/pnpm/dist-tags"),
    get("https://registry.npmjs.org/-/package/next/dist-tags"),
    get("https://www.postgresql.org/versions.json"),
  ]);
  const pg = databases.find((row) => row.major === major(postgres));
  const latestNode = nodes
    .find((row) => row.lts && row.version.startsWith("v" + major(node) + "."))
    ?.version.slice(1);
  const rows = [
    ["Node", node, latestNode],
    ["pnpm", pnpm, packages["latest-" + major(pnpm)]],
    ["Next.js", next, framework.latest],
    ["PostgreSQL", postgres, pg?.supported && pg.major + "." + pg.latestMinor],
  ];
  return rows.map(([name, current, latest]) => {
    if (!latest || !/^\d+\.\d+(\.\d+)?$/.test(latest))
      throw new Error(`No stable release for ${name} ${current}`);
    return { name, current, latest, review: current !== latest };
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const read = (path) => readFileSync(path, "utf8").trim();
  const pkg = JSON.parse(read("package.json"));
  const postgres = read("docker/postgres.yml").match(
    /^\s*image: postgres:(\d+\.\d+)-/m,
  )?.[1];
  if (!postgres) throw new Error("Expected a pinned PostgreSQL image");
  const rows = await versions({
    node: read(".nvmrc"),
    pnpm: pkg.packageManager.split("@")[1],
    next: pkg.dependencies.next,
    postgres,
  });
  for (const { name, current, latest, review } of rows) {
    console.log(
      `${review && process.env.GITHUB_ACTIONS ? "::warning::" : ""}${name} ${current}${review ? " → " + latest : " ✓"}`,
    );
  }
}
