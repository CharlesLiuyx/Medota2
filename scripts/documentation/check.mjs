import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { atlas, core, roots, skillRoot } from "./inputs.mjs";

const index = "docs/README.md";
const read = (root, file) => readFileSync(resolve(root, file), "utf8");
function files(root, directory) {
  if (!existsSync(resolve(root, directory))) return [];
  return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${directory}/${entry.name}`;
      return entry.isDirectory()
        ? files(root, path)
        : /\.(md|html|json)$/.test(path)
          ? [path]
          : [];
    },
  );
}
function withoutFences(text) {
  return text.replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, "");
}
function section(text, heading) {
  return (
    text
      .split(/^##[ \t]+/m)
      .slice(1)
      .find((part) => part.split("\n", 1)[0].trim() === heading) ?? ""
  );
}
function inlineLinks(prose) {
  return Array.from(
    prose.matchAll(
      /\[[^\]\n]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'][^\n]*?["'])?\s*\)/g,
    ),
    (match) => match[1] ?? match[2],
  );
}
function checkSkill(file, text, fail) {
  // Skill entry points use one-line name and description fields.
  const header =
    text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? "";
  const field = (key) =>
    header
      .match(new RegExp("^" + key + ":[ \\t]*(.*)$", "m"))?.[1]
      .trim()
      .replace(/^(['"])(.*)\1$/, "$2")
      .trim();
  const name = field("name");
  if (
    !name ||
    name.includes("/") ||
    file !== skillRoot + "/" + name + "/SKILL.md"
  )
    fail(file, "skill name must match its directory");
  if (!field("description")) fail(file, "missing skill description");
}
function anchors(text) {
  const result = new Set();
  const counts = new Map();
  for (const match of withoutFences(text).matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const slug = match[1]
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, "")
      .replace(/\s/g, "-");
    const count = counts.get(slug) ?? 0;
    counts.set(slug, count + 1);
    result.add(count ? `${slug}-${count}` : slug);
  }
  for (const match of text.matchAll(/\b(?:id|name)=["']([^"']+)["']/g))
    result.add(match[1]);
  return result;
}

function checkRegistry(text, inventory, target, fail) {
  const navigation = withoutFences(text);
  const rows =
    section(navigation, "文档清单").match(
      /^\|.+\|\r?\n\|(?: *:?-+:? *\|){3}\r?\n((?:\|.+\|(?:\r?\n|$))+)/m,
    )?.[1] ?? "";
  if (!rows) fail(index, "missing document status table under ## 文档清单");
  const registry = new Map();
  for (const match of rows.matchAll(
    /^\|\s*\[[^\]]+\]\(([^)]+)\)\s*\|\s*(active|reference|historical)\s*\|/gm,
  )) {
    const file = target(index, match[1]);
    if (!inventory.includes(file)) {
      fail(index, "indexed document does not exist: " + match[1]);
      continue;
    }
    if (registry.has(file)) fail(file, "duplicate index entry");
    registry.set(file, match[2]);
  }
  for (const file of inventory)
    if (file !== index && !registry.has(file))
      fail(file, "document missing from docs/README.md status table");

  const routes = new Set(
    inlineLinks(section(navigation, "按任务读取")).map((url) =>
      target(index, url),
    ),
  );
  for (const [file, status] of registry)
    if (
      status === "active" &&
      file.startsWith("docs/specs/") &&
      !routes.has(file)
    )
      fail(file, "active spec needs a direct link under ## 按任务读取");
  if (registry.get(atlas) !== "active")
    fail(atlas, "atlas must be indexed as active");
  return registry;
}

// Read static attributes only. The atlas has inline JS and CSS, neither of
// which defines a reference. Keep this check runnable on plain Node.
function atlasReferences(html, fail) {
  const ids = new Set();
  const nodeIds = new Set();
  const links = [];
  const markup = html.replace(
    /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  for (const [tag, name] of markup.matchAll(
    /<([a-z][\w:-]*)(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,
  )) {
    const attrs = {};
    for (const [, key, double, single, bare] of tag.matchAll(
      /\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
    ))
      attrs[key.toLowerCase()] = (double ?? single ?? bare)
        .replaceAll("&quot;", '"')
        .replaceAll("&amp;", "&");
    if (attrs.id) {
      if (ids.has(attrs.id)) fail(atlas, "duplicate id: " + attrs.id);
      ids.add(attrs.id);
    }
    if (attrs.href) links.push(attrs.href);
    const nodeId = attrs["data-node-id"];
    if (nodeId) {
      if (nodeIds.has(nodeId)) fail(atlas, "duplicate data-node-id: " + nodeId);
      nodeIds.add(nodeId);
    }
    if (attrs.class?.split(/\s+/).includes("node") && !nodeId)
      fail(atlas, "missing data-node-id on diagram node");
    if (attrs["data-files"] == null && nodeId == null) continue;
    let paths;
    try {
      paths = JSON.parse(attrs["data-files"]);
    } catch {
      paths = null;
    }
    if (
      !Array.isArray(paths) ||
      !paths.length ||
      paths.some(
        (path) => typeof path !== "string" || !path.trim() || isAbsolute(path),
      )
    ) {
      fail(atlas, "invalid data-files on " + (nodeId ?? name));
      continue;
    }
    // Atlas inspector links resolve from the repository root.
    for (const path of paths) links.push("../../" + path);
  }
  return { ids, links };
}

export function checkDocumentation(root = process.cwd()) {
  const errors = [];
  const warnings = [];
  const fail = (file, message) => errors.push(`${file}: ${message}`);
  const inventory = files(root, "docs");
  for (const file of [...roots, index, atlas, "opencode.json", "package.json"])
    if (!existsSync(resolve(root, file))) fail(file, "missing required entry");
  if (errors.length)
    return { errors, warnings, documents: inventory.length, coreBytes: 0 };
  const skills = files(root, skillRoot).filter((file) =>
    file.endsWith("/SKILL.md"),
  );
  if (!skills.length) fail(skillRoot, "missing repository skill entry");
  const markdown = [
    ...new Set([
      ...roots,
      ...skills,
      ...inventory.filter((file) => file.endsWith(".md")),
    ]),
  ];
  const texts = new Map(markdown.map((file) => [file, read(root, file)]));
  const graph = atlasReferences(read(root, atlas), fail);
  const anchorCache = new Map([[atlas, graph.ids]]);
  function target(file, url) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) return;
    let decoded;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      fail(file, `invalid URL: ${url}`);
      return;
    }
    const [path, fragment] = decoded.split("#");
    const absolute = path
      ? resolve(root, dirname(file), path)
      : resolve(root, file);
    const name = relative(root, absolute).replaceAll("\\", "/");
    if (
      name === ".." ||
      name.startsWith("../") ||
      isAbsolute(name) ||
      !existsSync(absolute)
    ) {
      fail(file, `missing local target: ${url}`);
      return;
    }
    if (fragment && (name.endsWith(".md") || name === atlas)) {
      if (!anchorCache.has(name))
        anchorCache.set(name, anchors(texts.get(name) ?? read(root, name)));
      if (!anchorCache.get(name).has(fragment))
        fail(file, `missing heading: ${url}`);
    }
    return name;
  }
  const registry = checkRegistry(texts.get(index), inventory, target, fail);
  for (const url of graph.links) target(atlas, url);
  const successors = new Map();
  const scripts = JSON.parse(read(root, "package.json")).scripts ?? {};
  const builtin = new Set([
    "install",
    "exec",
    "dlx",
    "add",
    "remove",
    "update",
    "why",
    "list",
    "store",
    "config",
    "--version",
  ]);
  for (const [file, text] of texts) {
    const prose = withoutFences(text);
    const links = new Set(inlineLinks(prose).map((url) => target(file, url)));
    if (file === "AGENTS.md")
      for (const skill of skills)
        if (!links.has(skill)) fail(file, "missing skill link: " + skill);
    if (skills.includes(file)) {
      checkSkill(file, text, fail);
      if (!links.has("AGENTS.md")) fail(file, "missing link to AGENTS.md");
    }
    for (const match of prose.matchAll(/^\s*\[[^\]]+\]:\s*<?([^\s>]+)>?/gm))
      target(file, match[1]);
    const next = [...prose.matchAll(/<!--\s*superseded-by:\s*(\S+)\s*-->/g)]
      .map((match) => target(file, match[1]))
      .filter(Boolean);
    if (next.length) successors.set(file, next);
    if (
      registry.get(file) === "historical" ||
      registry.get(file) === "reference"
    )
      continue;
    // Commands are parsed, never executed; parameters remain the owning CLI's contract.
    for (const match of text.matchAll(
      /\bpnpm\s+(?:run\s+)?([a-zA-Z][\w:-]*)/g,
    )) {
      if (!builtin.has(match[1]) && !Object.hasOwn(scripts, match[1]))
        fail(file, `unknown pnpm command: ${match[1]}`);
    }
    for (const match of text.matchAll(
      /\bpnpm\s+exec\s+tsx\s+((?:src|scripts)\/[\w./-]+)/g,
    ))
      target(file, relative(dirname(file), match[1]).replaceAll("\\", "/"));
  }
  function visit(file, stack = new Set()) {
    if (stack.has(file)) {
      fail(file, "cyclic superseded-by relation");
      return;
    }
    for (const next of successors.get(file) ?? [])
      visit(next, new Set([...stack, file]));
  }
  for (const file of successors.keys()) visit(file);
  const claude = texts.get("CLAUDE.md").trimEnd().replaceAll("\r\n", "\n");
  const imports = core.map((file) => "@" + file).join("\n");
  if (claude !== imports)
    fail(
      "CLAUDE.md",
      "expected only these context imports in order: " + core.join(", "),
    );
  try {
    const instructions =
      JSON.parse(read(root, "opencode.json")).instructions ?? [];
    // OpenCode reads root AGENTS.md natively; supplemental context is explicit.
    if (JSON.stringify(instructions) !== JSON.stringify(core.slice(1)))
      fail(
        "opencode.json",
        "expected only these context imports in order: " +
          core.slice(1).join(", "),
      );
  } catch {
    fail("opencode.json", "invalid client configuration");
  }
  const coreBytes = core.reduce(
    (sum, file) => sum + statSync(resolve(root, file)).size,
    0,
  );
  if (coreBytes > 20 * 1024)
    warnings.push(
      `Core context is ${coreBytes} bytes (target <= 20480); consolidate ownership, do not truncate.`,
    );
  return {
    errors: [...new Set(errors)],
    warnings,
    documents: inventory.length,
    coreBytes,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = checkDocumentation();
  result.errors.forEach((error) => console.error(`ERROR ${error}`));
  result.warnings.forEach((warning) => console.warn(`WARN ${warning}`));
  console.log(
    `Documentation: ${result.documents} indexed files; core ${result.coreBytes} bytes; ${result.errors.length} errors.`,
  );
  if (result.errors.length) process.exitCode = 1;
}
