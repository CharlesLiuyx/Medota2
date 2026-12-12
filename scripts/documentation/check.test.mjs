import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkDocumentation } from "./check.mjs";

const atlas = "docs/architecture/project-atlas.html";
const skill = ".agents/skills/example/SKILL.md";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "medota2-docs-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file, value) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), value);
  };
  for (const file of [
    "CONTEXT.md",
    "docs/current.md",
    "docs/development-environments.md",
    "docs/specs/workbench.md",
  ])
    put(file, "# 当前规则\n");
  put("AGENTS.md", `[example](${skill})\n`);
  put(
    skill,
    "---\nname: example\ndescription: Read the workbench rules\n---\n[Agent](../../../AGENTS.md)\n`pnpm check`\n",
  );
  put("README.md", "[current](docs/current.md#当前规则)\n`pnpm check`\n");
  put("CLAUDE.md", "@AGENTS.md\n@CONTEXT.md\n");
  put("opencode.json", JSON.stringify({ instructions: ["CONTEXT.md"] }));
  put(
    "package.json",
    JSON.stringify({ scripts: { check: "never execute this" } }),
  );
  const index = `## 按任务读取
[工作台](specs/workbench.md#当前规则)

## 文档清单
| 文档 | 状态 | 范围 |
| --- | --- | --- |
| [current](current.md) | active | state |
| [env](development-environments.md) | active | env |
| [spec](specs/workbench.md) | active | workbench |
| [atlas](architecture/project-atlas.html#workflow) | active | diagram |
| [old](old.md) | historical | old |
| [html](old.html) | historical | raw |
`;
  put("docs/README.md", index);
  put("docs/old.md", "`pnpm retired-script`\n");
  put("docs/old.html", '<a href="missing.md">old review</a>');
  put(
    atlas,
    `<section id="workflow">
    <a href="../current.md#当前规则">current</a>
    <button data-node-id="scope" data-files="[&quot;AGENTS.md&quot;]"></button>
    <!-- <a href="retired.md">removed link</a> -->
    <script>let example = '<a href="retired.md">example</a>';</script>
  </section>`,
  );
  return {
    root,
    put,
    index,
    errors: () => checkDocumentation(root).errors.join("\n"),
  };
}

test("checks live entries without executing commands or parsing historical HTML", (t) => {
  const { root, put, errors } = fixture(t);
  assert.deepEqual(checkDocumentation(root).errors, []);
  put("docs/new.md", "# New\n");
  put(
    "README.md",
    "[bad](docs/current.md#missing)\n[removed](src/removed.ts)\n`pnpm missing-script`\n",
  );
  put("docs/current.md", "<!-- superseded-by: old.md -->\n");
  put("docs/old.md", "<!-- superseded-by: current.md -->\n");
  const report = errors();
  for (const expected of [
    "missing from",
    "missing heading",
    "src/removed.ts",
    "unknown pnpm command",
    "cyclic superseded-by",
  ])
    assert.ok(report.includes(expected), expected);
});

test("clients import only the ordered core and only that core counts toward 20 KiB", (t) => {
  const { root, put, errors } = fixture(t);
  const large = "# 当前规则\n" + "x".repeat(21 * 1024);
  put("docs/development-environments.md", large);
  assert.equal(checkDocumentation(root).warnings.length, 0);
  put("CONTEXT.md", large);
  assert.equal(checkDocumentation(root).warnings.length, 1);
  put("CLAUDE.md", "@CONTEXT.md\n@AGENTS.md\n");
  put(
    "opencode.json",
    JSON.stringify({ instructions: ["CONTEXT.md", "docs/current.md"] }),
  );
  assert.match(errors(), /CLAUDE.md: .*context imports/);
  assert.match(errors(), /opencode.json: .*context imports/);
  put("CLAUDE.md", "@AGENTS.md\n@missing.md\n");
  put("opencode.json", "{}");
  assert.match(errors(), /CLAUDE.md: .*context imports/);
  assert.match(errors(), /opencode.json: .*context imports/);
});

test("only the inventory table registers files and each active spec has a task route", (t) => {
  const { put, index, errors } = fixture(t);
  put("docs/new.md", "# New\n");
  put(
    "docs/README.md",
    index.replace(
      "[工作台](specs/workbench.md#当前规则)",
      "| [new](new.md) | active | new |",
    ),
  );
  assert.match(errors(), /docs\/new.md: document missing/);
  assert.match(errors(), /workbench.md: active spec needs a direct link/);
});

test("skills link both ways and have matching metadata, commands and local references", (t) => {
  const { put, errors } = fixture(t);
  put("AGENTS.md", "# Agent\n");
  put(
    skill,
    "---\nname: renamed\ndescription: ''\n---\n[bad](missing.md)\n`pnpm retired-script`",
  );
  const report = errors();
  for (const expected of [
    "missing skill link",
    "missing link to AGENTS.md",
    "skill name must match",
    "missing skill description",
    "missing.md",
    "unknown pnpm command: retired-script",
  ])
    assert.ok(report.includes(expected), expected);
});

test("atlas references use real element IDs, page-relative links and repository paths", (t) => {
  const { put, errors } = fixture(t);
  put(
    atlas,
    `<button data-node-id="workflow" data-files='["src/removed.ts"]'></button>
    <a href="../deleted.md">bad link</a>
    <a href="#missing">anchor</a>
    <button data-node-id="workflow" data-files='["README.md"]'></button>
    <button class="node"></button>
    <button data-files="not JSON"></button>
    <button data-node-id="no-files"></button>`,
  );
  const report = errors();
  for (const expected of [
    "project-atlas.html#workflow",
    "src/removed.ts",
    "../deleted.md",
    "missing heading: #missing",
    "duplicate data-node-id: workflow",
    "missing data-node-id on diagram node",
    "invalid data-files on button",
    "invalid data-files on no-files",
  ])
    assert.ok(report.includes(expected), expected);
});

test("repository documentation is indexed and reachable", () => {
  assert.deepEqual(checkDocumentation().errors, []);
});
