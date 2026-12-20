/** Read-only browser probe. Run against an already running local workbench. */
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    mobile: { type: "boolean" },
    early: { type: "boolean" },
    delay: { type: "string" },
    all: { type: "string" },
    pages: { type: "boolean" },
    images: { type: "boolean" },
    fresh: { type: "boolean" },
    interrupt: { type: "string" },
    type: { type: "boolean" },
  },
});
const url = new URL(positionals[0]);
if (
  positionals.length !== 1 ||
  url.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
  url.username ||
  url.password ||
  url.pathname !== "/" ||
  url.search ||
  url.hash
)
  throw new Error(
    "Provide a local workbench origin such as http://127.0.0.1:43187",
  );
const expected = Number(values.all);
const interrupt = values.interrupt;
const destinations = [
  "hero",
  "abilities",
  "units",
  "items",
  "attributes",
  "map",
];
if (
  interrupt !== undefined &&
  (!destinations.includes(interrupt) ||
    values.pages ||
    values.all !== undefined ||
    values.fresh)
)
  throw new Error(
    `Use --interrupt <${destinations.join("|")}> without --pages, --all or --fresh`,
  );
if (values.type && !interrupt) throw new Error("--type requires --interrupt");
if (values.pages && values.all !== undefined)
  throw new Error("Choose either --pages or --all <roster size>");
if (values.pages && values.fresh)
  throw new Error(
    "--fresh measures one hero per visit, use it without --pages",
  );
if (
  values.all !== undefined &&
  (!Number.isSafeInteger(expected) || expected < 1)
)
  throw new Error("--all requires the expected roster size");
const mobile = Boolean(values.mobile);
const delay = Number(values.delay ?? (values.early || interrupt ? 0 : 1800));
if (
  (values.early && values.delay !== undefined) ||
  values.delay === "" ||
  !Number.isSafeInteger(delay) ||
  delay < 0 ||
  delay > 2_147_483_647
)
  throw new Error("Use either --early or --delay <milliseconds>");
const browser = await chromium.launch({ channel: "chromium" });
const errors = [];
const documents = [];
async function openCatalog() {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1546, height: 900 },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 250));
  });
  await page.addInitScript(
    ({ touch, images }) => {
      let press;
      document.addEventListener(
        "pointerdown",
        (e) => {
          press = e.timeStamp;
        },
        true,
      );
      document.addEventListener(
        "click",
        (e) => {
          const link = e.target.closest("a[href]");
          if (!link) return;
          const path = new URL(link.href).pathname;
          const start = touch ? (press ?? e.timeStamp) : e.timeStamp;
          const name = link.querySelector("h3")?.textContent.trim();
          const sample = { path };
          if (location.pathname === "/changes" && path !== "/changes")
            sample.pendingAtClick = !document.querySelector(
              "main table tbody tr",
            );
          const hero = path.startsWith("/heroes/");
          const detail = path.split("/").length === 3;
          const mark = (key) => {
            if (sample[key] != null) return;
            sample[key] = Math.round(performance.now() - start);
            requestAnimationFrame(() => {
              sample[key + "Paint"] = Math.round(performance.now() - start);
            });
          };
          const ready = (main, heading) => {
            if (path === "/heroes")
              return main.querySelector(
                '[data-live-results] a[href^="/heroes/"][data-interactive-ready=true]',
              );
            if (hero)
              return (
                name &&
                heading.textContent.includes(name) &&
                main.querySelector("[data-hero-stat]") &&
                main.querySelector("[data-ability-header]") &&
                main.querySelector("[data-interactive-ready=true]") &&
                main.querySelector(".hero-overview input[type=range]:enabled")
              );
            if (path === "/map") {
              const canvas = main.querySelector("canvas");
              if (!canvas || !Number(canvas.dataset.paints)) return;
              if (Number(canvas.dataset.textureWidth)) mark("texture");
              return canvas.dataset.backgroundReady === "true" && canvas;
            }
            if (path === "/changes") {
              if (!main.querySelector("form input[name=q]:enabled")) return;
              mark("controls");
              return main.querySelector("table tbody tr");
            }
            if (detail)
              return main.querySelector(
                path.startsWith("/attributes/") ? "section" : "details summary",
              );
            return (
              !main.querySelector("input[name=q]:disabled") &&
              main.querySelector(`a[href^="${path}/"]`)
            );
          };
          window.heroSample = sample;
          // No polling through the driver on the critical path. The following
          // frame is a presentation opportunity, not a hardware paint timestamp.
          const check = () => {
            if (window.heroSample !== sample) return;
            const main = document.querySelector("main");
            const heading = main?.querySelector("h1");
            if (
              location.pathname === path &&
              heading &&
              ready(main, heading)?.getClientRects?.().length
            ) {
              sample.content = Math.round(performance.now() - start);
              if (images && hero) {
                // Observe primary artwork independently. Press the level key
                // as soon as the controls work, even if images are still loading.
                const loaded = (img) => img?.complete && img.naturalWidth > 0;
                const observe = () => {
                  if (window.heroSample !== sample) return;
                  const portrait = main.querySelector(
                    '.hero-overview img[src*="/valve-assets/hero/"]',
                  );
                  if (loaded(portrait)) mark("portrait");
                  const headers = [
                    ...main.querySelectorAll("[data-ability-header]"),
                  ].slice(0, 3);
                  if (
                    headers.length &&
                    headers.every((h) => loaded(h.querySelector("img")))
                  )
                    mark("icons");
                  if (sample.portrait == null || sample.icons == null)
                    requestAnimationFrame(observe);
                };
                observe();
              }
              requestAnimationFrame(() => {
                sample.presented = Math.round(performance.now() - start);
                sample.interactive =
                  sample.controlsPaint ??
                  sample.texturePaint ??
                  sample.presented;
              });
              return;
            }
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        },
        true,
      );
      document.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "ArrowRight" || !e.target.matches("input[type=range]"))
            return;
          const sample = window.heroSample;
          const check = () => {
            if (sample !== window.heroSample) return;
            if (
              e.target.value === "2" &&
              document.querySelector("main output")?.textContent === "2"
            ) {
              requestAnimationFrame(() => {
                sample.level = Math.round(performance.now() - e.timeStamp);
              });
              return;
            }
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        },
        true,
      );
    },
    { touch: mobile, images: Boolean(values.images) },
  );
  await page.goto(new URL("/heroes?lang=zh-CN", url).href);
  const main = page.locator("main");
  await main
    .locator('a[href^="/heroes/"][data-interactive-ready=true]')
    .first()
    .waitFor();
  if (delay && !interrupt) await page.waitForTimeout(delay);
  const release = new URL(page.url()).searchParams.get("release");
  if (!release) throw new Error("The catalog has no pinned release");
  page.on("request", (r) => {
    if (r.resourceType() === "document")
      documents.push(new URL(r.url()).pathname);
  });
  return { page, main, release };
}

try {
  const catalog = await openCatalog();
  const { page, main, release } = catalog;
  const paths = [
    "/heroes/skeleton_king",
    "/heroes/axe",
    "/heroes/nevermore",
    "/heroes/invoker",
    "/heroes/pudge",
    "/heroes/antimage",
  ];
  if (expected) {
    const links = main.locator('a[href^="/heroes/"]');
    await page.waitForFunction(
      (size) =>
        document.querySelectorAll('main a[href^="/heroes/"]').length === size,
      expected,
      { timeout: 10000 },
    );
    const roster = await links.evaluateAll((nodes) =>
      nodes.map((a) => new URL(a.href).pathname),
    );
    if (new Set(roster).size !== expected)
      throw new Error("Missing or duplicate heroes");
    paths.splice(0, paths.length, ...roster);
  }
  const rows = [];
  async function open(target, { page, main } = catalog) {
    const root = target.includes("/", 1) ? main : page.locator("header nav");
    const prefix = target.endsWith("/") ? target : target + "?";
    const anchor = root.locator(`a[href^="${prefix}"]`).first();
    const path = target.endsWith("/")
      ? await anchor.evaluate((link) => new URL(link.href).pathname)
      : target;
    if (mobile) await anchor.tap();
    else await anchor.click();
    await page.waitForFunction(
      ({ target, controlsOnly }) =>
        window.heroSample?.path === target &&
        (controlsOnly
          ? window.heroSample.controlsPaint
          : window.heroSample.presented) != null,
      { target: path, controlsOnly: Boolean(interrupt && path === "/changes") },
      { timeout: 10000 },
    );
    if (new URL(page.url()).searchParams.get("release") !== release)
      throw new Error("Release changed during navigation");
    if (path.startsWith("/heroes/")) {
      await main
        .locator(".hero-overview input[type=range]")
        .first()
        .press("ArrowRight");
      await page.waitForFunction(
        () => !window.heroSample || window.heroSample.level != null,
        null,
        { timeout: 2500 },
      );
      if (values.images) {
        await page
          .waitForFunction(
            () =>
              !window.heroSample ||
              (window.heroSample.portraitPaint != null &&
                window.heroSample.iconsPaint != null),
            null,
            { timeout: 2500 },
          )
          .catch(() => errors.push(`Primary images incomplete: ${path}`));
      }
    }
    const sample = await page.evaluate(() => window.heroSample);
    if (!sample || sample.path !== path)
      throw new Error(`Navigation interrupted while measuring ${path}`);
    return sample;
  }
  // A trailing slash picks the first real link in that catalog.
  const catalogs = ["/abilities", "/units", "/items", "/attributes"];
  let interruption;
  if (interrupt) {
    const { controlsPaint } = await open("/changes");
    interruption = { target: interrupt, controlsPaint };
    if (values.type) {
      const input = main.locator("input[name=q]").first();
      await input.focus();
      await input.evaluate((node) => {
        node.addEventListener(
          "input",
          (event) => {
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (node.value === "x" && document.activeElement === node)
                  window.heroSample.typed = Math.round(
                    performance.now() - event.timeStamp,
                  );
              }),
            );
          },
          { once: true },
        );
      });
      await page.keyboard.type("x");
      await page.waitForFunction(() => window.heroSample?.typed != null, null, {
        timeout: 2500,
      });
      interruption.inputPaint = await page.evaluate(
        () => window.heroSample.typed,
      );
    }
    if (delay) await page.waitForTimeout(delay);
    if (interrupt === "hero") {
      rows.push(await open("/heroes"));
      rows.push(await open("/heroes/skeleton_king"));
    } else {
      rows.push(await open("/" + interrupt));
    }
  }
  const sequence = interrupt
    ? []
    : values.pages
      ? [
          ...paths.slice(0, 5).flatMap((path) => [path, "/heroes"]),
          ...catalogs.flatMap((path) => [path, path + "/"]),
          "/map",
          "/changes",
          "/heroes",
          paths[5],
          "/heroes",
          ...catalogs,
          "/map",
          "/changes",
          "/heroes",
        ]
      : paths;
  if (values.fresh) await page.close();
  for (const path of sequence) {
    if (values.fresh) {
      // Browser.newPage gives each hero an empty context. Do not use the
      // context that discovered the roster for the first sample.
      const visit = await openCatalog();
      if (visit.release !== release)
        throw new Error("Release changed between visits");
      await visit.main
        .locator(`a[href^="${path}?"][data-interactive-ready=true]`)
        .first()
        .waitFor({ timeout: 10000 });
      rows.push(await open(path, visit));
      await visit.page.close();
      continue;
    }
    if (!mobile) await page.mouse.move(1100, 70);
    const row = await open(path);
    if (!values.pages) {
      await page.waitForTimeout(85);
      row.back = (await open("/heroes")).presented;
    }
    rows.push(row);
    await page.waitForTimeout(values.pages ? (values.early ? 80 : 450) : 85);
  }
  const results = {};
  for (const field of [
    "interactive",
    "presented",
    "portraitPaint",
    "iconsPaint",
    "level",
    "back",
  ]) {
    const samples = rows
      .map((r) => r[field])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!samples.length) continue;
    const quantile = (p) => samples[Math.ceil(samples.length * p) - 1];
    results[field] = {
      p50: quantile(0.5),
      p95: quantile(0.95),
      max: quantile(1),
      overOrAt200: samples.filter((v) => v >= 200).length,
    };
  }
  console.log(
    JSON.stringify(
      {
        release,
        mobile,
        early: delay === 0,
        fresh: Boolean(values.fresh),
        interruption,
        images: Boolean(values.images),
        delay,
        count: rows.length,
        results,
        documents,
        errors,
        rows,
      },
      null,
      2,
    ),
  );
  if (documents.length || errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
