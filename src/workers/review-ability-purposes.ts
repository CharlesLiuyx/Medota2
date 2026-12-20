import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { writePurposeDraft } from "./purpose-report";
import type {
  PurposeReview,
  UpdateInputs,
  UpdateSource,
} from "@/data/ability-purposes/reviews/types";
import { mapNotices } from "@/server/ability-purpose/notices";
import { inspectPurposeReview } from "@/server/ability-purpose/review";
import { prepareWorker } from "./worker-utils";

async function readInputs(path: string): Promise<UpdateInputs> {
  const input = JSON.parse(await readFile(path, "utf8")) as {
    sources: Array<
      Pick<UpdateSource, "kind" | "url" | "sha256"> & { file: string }
    >;
    links?: UpdateInputs["links"];
    noAnnouncement?: string;
  };
  const sources = await Promise.all(
    input.sources.map(async (source) =>
      mapNotices(await readFile(resolve(dirname(path), source.file)), source),
    ),
  );
  return {
    sources,
    links: input.links ?? [],
    ...(input.noAnnouncement ? { noAnnouncement: input.noAnnouncement } : {}),
  };
}
async function main() {
  const { values: args } = parseArgs({
    options: {
      candidate: { type: "string" },
      base: { type: "string" },
      sources: { type: "string" },
      out: { type: "string" },
      check: { type: "string" },
      draft: { type: "boolean" },
      "require-reviewed": { type: "boolean" },
    },
  });
  if (!args.candidate) throw Error("--candidate <catalog-id> is required.");
  if (args.check && !args.sources)
    throw Error("复核草稿需要同时指定 --sources，以重新读取固定公告。");
  if (args.check && args.draft) throw Error("请选择生成或复核草稿。");
  const inputs = args.sources ? await readInputs(args.sources) : undefined;
  const submission: PurposeReview | undefined = args.check
    ? JSON.parse(await readFile(args.check, "utf8"))
    : undefined;
  const { pool } = await prepareWorker("read");
  try {
    const { draft, summary } = await pool.readSnapshot((db) =>
      inspectPurposeReview(db, args.candidate!, {
        base: args.base,
        inputs,
        submission,
        draft: args.draft,
      }),
    );
    const file = submission
      ? undefined
      : await writePurposeDraft({ draft, summary }, args);
    console.log(
      JSON.stringify({ abilityPurposes: { ...summary, file } }, null, 2),
    );
    if (
      (args["require-reviewed"] &&
        (!summary.ready ||
          !summary.registered ||
          !!submission ||
          !!args.draft)) ||
      (!summary.ready && (!!submission || (summary.registered && !args.draft)))
    ) {
      console.error(`技能作用尚未通过版本复核。运行 ${summary.command}`);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
