import { assertOutboundNetworkAllowed } from "@/config/network-policy";
import { sha256 } from "@/importers/dota-map/files";
import { publicGeometry } from "@/importers/dota-map/public-geometry";
import { mapPackageSchema } from "@/domain/map/schema";
import {
  publicNavigation,
  decodeHeight,
  publicHeightPath,
  publicNavPath,
  renderTerrain,
} from "@/importers/dota-map/public-terrain";
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { argument } from "@/importers/dota-map/files";
import {
  publicPackage,
  publicPaths,
  optionalLayers,
} from "@/importers/dota-map/public-package";
async function main() {
  const args = process.argv.slice(2),
    commit = argument(args, "commit"),
    revision = argument(args, "patch"),
    patch = revision.split("-")[0],
    output = resolve(argument(args, "output"));
  if (
    !/^[a-f0-9]{40}$/.test(commit) ||
    !/^\d+\.\d+[a-z]?(?:-v[1-9]\d*)?$/.test(revision)
  )
    throw new Error("Use a full Git commit and exact gameplay patch");
  try {
    await stat(output);
    throw new Error("Output directory already exists");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  const paths = publicPaths(revision);
  assertOutboundNetworkAllowed(
    "https://raw.githubusercontent.com",
    "map candidate",
  );
  await mkdir(dirname(output), { recursive: true });
  const staging = await mkdtemp(
    resolve(dirname(output), `.${basename(output)}-`),
  );
  try {
    const files = await Promise.all(
      [...paths, ...optionalLayers(revision)].map(async (path) => {
        const response = await fetch(
          `https://raw.githubusercontent.com/sikleq/Sloppy/${commit}/${path}`,
          { redirect: "error", signal: AbortSignal.timeout(60000) },
        );
        if (response.status === 404 && !paths.includes(path)) return null;
        if (!response.ok)
          throw new Error(`Download ${path}: ${response.status}`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length > 16 * 1024 * 1024)
          throw new Error("Unexpectedly large map asset");
        const destination = resolve(staging, "source", path);
        await mkdir(dirname(destination), { recursive: true });
        await writeFile(destination, bytes);
        return { path, bytes };
      }),
    );
    const input = new Map(
      files.filter((f) => f !== null).map((f) => [f.path, f.bytes]),
    );
    const map = await publicPackage(
      commit,
      revision,
      input,
      new Date().toISOString(),
    );
    const raw = JSON.parse(input.get(paths[3])!.toString());
    if (raw.data.path_corner) {
      const { lanes, geometry } = publicGeometry(raw.data);
      map.lanePaths = lanes;
      map.geometry = geometry;
      map.coverage.skippedEntities = 0;
    }
    for (const [path, bytes] of input) {
      if (paths.includes(path)) continue;
      map.provenance.files.push({ path, sha256: sha256(bytes) });
      map.provenance.source_path.push(path);
    }
    const [g, h] = optionalLayers(revision);
    const nav = input.has(g) ? publicNavigation(input.get(g)!) : null;
    const height = input.has(h) ? await decodeHeight(input.get(h)!) : null;
    for (const [path, b] of [
      [publicNavPath, nav],
      [publicHeightPath, height],
    ] as const)
      if (b) {
        await mkdir(resolve(staging, "source", "community"), {
          recursive: true,
        });
        await writeFile(resolve(staging, "source", path), b);
        map.provenance.files.push({ path, sha256: sha256(b) });
        map.provenance.source_path.push(path);
      }
    if (nav && height)
      for (const [file, b] of await renderTerrain(map, nav, height))
        await writeFile(resolve(staging, file), b);
    map.provenance.importer_version = "sloppy-map/3";
    mapPackageSchema.parse(map);
    const bytes = input.get(paths[4])!;
    await writeFile(resolve(staging, "overview.webp"), bytes);
    await writeFile(resolve(staging, "map.json"), JSON.stringify(map));
    await rename(staging, output);
    console.log(
      JSON.stringify(
        {
          output,
          patch,
          clientVersion: null,
          points: map.points.length,
          zones: map.zones.length,
          lanes: map.lanePaths.length,
          missing: optionalLayers(revision).filter((p) => !input.has(p)),
          image: map.image,
          sourceCommit: commit,
          mapSha1: map.provenance.public_source!.map_sha1,
        },
        null,
        2,
      ),
    );
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
