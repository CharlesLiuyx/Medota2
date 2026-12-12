import sharp from "sharp";
import { assertOutboundNetworkAllowed } from "@/config/network-policy";
import { sha256 } from "@/lib/hash";
import initial from "@/data/patch-notes/7.42.manifest.json";
import update from "@/data/patch-notes/7.42a.manifest.json";

// The PNGs are independent extractions. Only accept reviewed item identities
// and exact file content. Their client build is unknown.
const repository = "sikleq/Sloppy";
const commit = "65130868bb4ce54d9403c5adcbab7e25219db271";
const icons = new Map([
  [
    "item_berserkers_hood",
    "ef432b473ee3ec50df368ba9bd3ecbb1d738786009897775ff65029b37fae3af",
  ],
  [
    "item_claszian_timepiece",
    "e15945939fc65199b1ae6601a7919ed4c4c887da1e168a68eda196649e863533",
  ],
  [
    "item_nothl_sigil",
    "973c5db2ca8379130db7b6bb108c29ea1d665ad7a2b00738739daa3ce2a83efa",
  ],
]);

export async function readSupplementalItemIcon(
  key: string,
  catalogCommit?: string,
) {
  const expected = icons.get(key);
  if (
    !expected ||
    (catalogCommit !== update.source_commit &&
      catalogCommit !== initial.source_commit)
  )
    return null;
  const logicalPath = "icons/items/" + key.slice(5) + ".png";
  const sourceUrl =
    "https://raw.githubusercontent.com/" +
    repository +
    "/" +
    commit +
    "/" +
    logicalPath;
  assertOutboundNetworkAllowed(sourceUrl, "Pinned item images");
  const response = await fetch(sourceUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !response.body)
    throw new Error(
      "Failed to load pinned item icon " + key + " HTTP " + response.status,
    );
  const reader = response.body.getReader(),
    parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 128 * 1024) throw new Error("Oversized item icon " + key);
      parts.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = Buffer.concat(parts);
  if (sha256(bytes) !== expected)
    throw new Error("Item icon checksum mismatch " + key);
  const { width, height, format } = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: 88 * 64,
  }).metadata();
  if (format !== "png" || width !== 88 || height !== 64)
    throw new Error("Invalid item icon " + key);
  return {
    bytes,
    width,
    height,
    mimeType: "image/png" as const,
    logicalPath,
    sourceUrl,
    repository,
    commit,
  };
}
