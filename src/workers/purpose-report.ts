import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { canonicalJsonSha256 } from "@/lib/hash";
import {
  inspectPurposeReview,
  reviewCommand,
} from "@/server/ability-purpose/review";
import type { VerifiedDatabase } from "@/server/environment/contract";

type ReviewResult = Awaited<ReturnType<typeof inspectPurposeReview>>;
export async function writePurposeDraft(
  { draft, summary }: ReviewResult,
  args: { out?: string; draft?: boolean } = {},
) {
  let file: string | undefined;
  if (draft && (args.out || !summary.ready || args.draft)) {
    const payload = JSON.stringify(draft, null, 2) + "\n";
    file =
      args.out ??
      `.medota2/ability-purposes/${summary.catalogId}/${canonicalJsonSha256(draft)}.json`;
    await mkdir(dirname(file), { recursive: true });
    try {
      await writeFile(file, payload, { flag: "wx" });
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EEXIST" ||
        (await readFile(file, "utf8")) !== payload
      )
        throw Error(`无法写入新草稿，请指定未占用的 --out 路径 ${file}`, {
          cause: error,
        });
    }
  }

  return file;
}

/** Catalog persistence is complete by this point. A pending queue is kept
 * separate from import status; approval is rechecked at promotion. */
export async function reportImportedPurposes(
  pool: VerifiedDatabase<"import">,
  id: string,
) {
  try {
    const client = await pool.connect();
    let result: ReviewResult;
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      result = await inspectPurposeReview(client, id);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return { ...result.summary, file: await writePurposeDraft(result) };
  } catch (error) {
    return {
      ready: false,
      command: reviewCommand(id),
      problems: [error instanceof Error ? error.message : String(error)],
    };
  }
}
