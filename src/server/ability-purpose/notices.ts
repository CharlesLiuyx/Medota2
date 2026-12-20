import { gunzipSync } from "node:zlib";
import type { UpdateSource } from "@/data/ability-purposes/reviews/types";
import { canonicalJsonSha256, sha256 } from "@/lib/hash";

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const escapeKey = (k: string) => k.replace(/~/gu, "~0").replace(/\//gu, "~1");
type Descriptor = Pick<UpdateSource, "url" | "sha256" | "kind">;

/** Store pointers and evidence hashes, never copy patch text into the client or ledger. */
export function mapNotices(bytes: Buffer, source: Descriptor): UpdateSource {
  const data = bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes;
  if (sha256(data) !== source.sha256 || !/^https:\/\//u.test(source.url))
    throw Error("公告来源或内容摘要不符");
  const doc: unknown = JSON.parse(data.toString("utf8"));
  if (
    !object(doc) ||
    typeof doc.patch_number !== "string" ||
    !doc.patch_number.trim() ||
    (source.kind === "patch"
      ? doc.success !== true
      : source.kind !== "supplement" || !Array.isArray(doc.entries))
  )
    throw Error("未知公告类型、补丁号缺失或响应失败");
  const entries: UpdateSource["entries"] = [];
  function walk(value: unknown, path: string, owner: string) {
    if (Array.isArray(value)) {
      value.forEach((child, i) => walk(child, `${path}/${i}`, owner));
      return;
    }
    if (!object(value)) return;
    let subject = owner;
    if (path.startsWith("/heroes/") && Number.isInteger(value.hero_id))
      subject = `hero:${value.hero_id}`;
    if (path.startsWith("/heroes/") && Number.isInteger(value.ability_id))
      subject = `ability-id:${value.ability_id}`;
    if (
      /^\/(?:items|neutral_items)\//u.test(path) &&
      Number.isInteger(value.ability_id)
    )
      subject = `item-id:${value.ability_id}`;
    if (path.startsWith("/neutral_creeps/") && typeof value.name === "string")
      subject = `unit:${value.name}`;
    if (
      source.kind === "supplement" &&
      typeof value.subject === "string" &&
      value.subject.trim()
    )
      subject = value.subject;
    if ("note" in value) {
      if (typeof value.note !== "string" || !value.note.trim())
        throw Error(`无效正文 ${path}`);
      entries.push([path, subject, canonicalJsonSha256(value)]);
    } else if (typeof value.title === "string" && value.title.trim()) {
      entries.push([`${path}/title`, "heading", sha256(value.title)]);
    }
    for (const [key, child] of Object.entries(value))
      walk(child, `${path}/${escapeKey(key)}`, subject);
  }
  walk(doc, "", "rules");
  if (!entries.some(([, s]) => s !== "heading"))
    throw Error("公告没有可定位的更新条目");
  return {
    kind: source.kind,
    url: source.url,
    sha256: source.sha256,
    patch: doc.patch_number,
    entries,
  };
}
