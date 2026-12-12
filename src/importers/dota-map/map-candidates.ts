import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { assertOutboundNetworkAllowed } from "@/config/network-policy";
import { discoverRemoteCommit } from "@/importers/catalog-source-lock";
import { readPinnedGameplayVersion } from "@/importers/dota-vpk/gameplay-version";
import { loadMapPackage } from "@/server/map/packages";
import { checkedFile, sha256 } from "./files";
import { mapRevisions } from "./public-package";
import pins from "@/data/map/public-layers.v1.json";

// A candidate is intentionally separate from the selected release. Collect
// every exact revision, leaving ambiguous depot identities for review.
export async function prepareMapCandidates(
  commit: string,
  steamHash: string,
  run: (worker: string, args: string[]) => Promise<string>,
) {
  const patch = await readPinnedGameplayVersion(commit, steamHash);
  if (!patch)
    throw Error("Cannot determine the gameplay patch for map collection");
  const repo = "https://github.com/sikleq/Sloppy";
  assertOutboundNetworkAllowed(repo, "map discovery");
  const known = pins.patches[patch as keyof typeof pins.patches];
  const source = known
    ? pins.commit
    : await discoverRemoteCommit(repo + ".git");
  const response = await fetch(
    "https://raw.githubusercontent.com/sikleq/Sloppy/" +
      source +
      "/data/map/patch_maps.json",
    { redirect: "error", signal: AbortSignal.timeout(30000) },
  );
  if (!response.ok) throw Error("Map discovery HTTP " + response.status);
  const revisions = mapRevisions(patch, await response.json()).filter(
    (r) => !known || r === known.revision,
  );
  if (!revisions.length)
    console.warn("No matching public map at " + source + " for " + patch);
  const failures = [];
  for (const revision of revisions) {
    const output = resolve(".medota2/map-candidates", commit, source, revision);
    try {
      if (!existsSync(output))
        await run("src/workers/import-public-map.ts", [
          "--commit",
          source,
          "--patch",
          revision,
          "--output",
          output,
        ]);
      const pkg = await loadMapPackage(undefined, output);
      if (
        !pkg ||
        pkg.map.provenance.source_commit !== source ||
        pkg.map.provenance.public_source?.revision !== revision ||
        (known && pkg.map.provenance.public_source?.map_sha1 !== known.mapSha1)
      )
        throw Error("Candidate identity mismatch");
      if (known)
        for (const [path, hash] of Object.entries(known.files)) {
          if (
            !pkg.map.provenance.files.some(
              (f) => f.path === path && f.sha256 === hash,
            )
          )
            throw Error("Pinned candidate file missing or changed: " + path);
        }
      for (const f of pkg.map.provenance.files)
        await checkedFile(
          resolve(output, "source"),
          f.path,
          pkg.map.provenance.files,
        );
      for (const f of [pkg.map.image, ...pkg.map.rasterLayers])
        await checkedFile(output, f.file, [{ path: f.file, sha256: f.sha256 }]);
      console.log(
        JSON.stringify({
          revision,
          output,
          mapSha1: pkg.map.provenance.public_source.map_sha1,
          content: sha256(JSON.stringify(pkg.map)),
          review: !known,
        }),
      );
    } catch (e) {
      failures.push(String(e));
    }
  }
  if (failures.length) throw Error(failures.join("\n"));
}
