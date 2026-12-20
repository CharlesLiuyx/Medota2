import { afterEach, expect, it, vi } from "vitest";
import { warmBrowserOrigin } from "@/development/warm-browser";
import { warmCatalogRoutes } from "@/development/warm-catalog";

afterEach(() => vi.unstubAllGlobals());

it("warms one pinned route per catalog and only same-origin browser chunks", async () => {
  const requests: URL[] = [];
  const origin = "http://127.0.0.1:3000";
  vi.stubGlobal("fetch", async (target: string) => {
    const url = new URL(target);
    requests.push(url);
    if (url.pathname === "/api/catalog/head")
      return Response.json({
        datasetVersionId: "pinned",
        assetDatasetVersionId: "icons",
      });
    if (url.pathname.startsWith("/api/"))
      return Response.json({
        items: [{ slug: "axe", internalName: "axe_call" }],
      });
    if (url.pathname === "/map")
      return new Response(
        `<link href="/map/assets/overview.webp?v=${"a".repeat(64)}&amp;version=v3&amp;size=1536">`,
      );
    if (url.pathname === "/dev/database")
      return new Response(
        '<script src="/_next/static/chunks/inspector.js"></script>',
      );
    return new Response(`<script src="/_next/static/chunks/app.js"></script>
      <script src="https://example.invalid/other.js"></script>
      <a href="${url.pathname}/first?lang=zh-CN">1</a><a href="${url.pathname}/second">2</a>`);
  });
  await warmCatalogRoutes(origin);
  expect(requests.every((url) => url.origin === origin)).toBe(true);
  expect(requests.map((url) => url.pathname)).toEqual(
    expect.arrayContaining([
      "/heroes/axe",
      "/abilities/axe_call",
      "/units/first",
      "/items/first",
      "/attributes/first",
      "/map/assets/overview.webp",
      "/changes",
      "/research",
      "/api/catalog/search",
      "/dev/database",
      "/_next/static/chunks/inspector.js",
    ]),
  );
  expect(
    requests
      .filter((url) => url.pathname === "/dev/database")
      .map((url) => url.search),
  ).toEqual([""]);
  expect(
    requests.some((url) => url.pathname.startsWith("/api/development/")),
  ).toBe(false);
  expect(
    requests.filter((url) => url.pathname.endsWith("app.js")),
  ).toHaveLength(1);
  expect(requests.some((url) => url.pathname.includes("second"))).toBe(false);
  for (const url of requests.filter((url) =>
    /^\/(heroes|abilities|units|items|attributes|changes|research|map)(\/\w+)?$/u.test(
      url.pathname,
    ),
  ))
    expect(url.searchParams.get("release")).toBe("c:pinned");
  expect(
    requests
      .find((url) => url.pathname.endsWith("overview.webp"))
      ?.searchParams.get("version"),
  ).toBe("v3");
});

it("continues after an optional missing page and cancels queued warmups on shutdown", async () => {
  const seen: string[] = [];
  const abort = new AbortController();
  vi.stubGlobal("fetch", async (target: string) => {
    const { pathname } = new URL(target);
    seen.push(pathname);
    if (pathname === "/api/catalog/head")
      return Response.json({ datasetVersionId: "pinned" });
    if (pathname === "/items") return new Response("", { status: 503 });
    if (pathname === "/map") abort.abort();
    return Response.json({ items: [] });
  });
  await expect(
    warmCatalogRoutes("http://127.0.0.1", abort.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(seen).toContain("/attributes");
  expect(seen).not.toContain("/changes");
});

function serve(manifestRelease = "c:catalog", valuesStatus = 200) {
  const requests: Array<{ url: URL; init?: RequestInit }> = [];
  vi.stubGlobal("fetch", async (target: string, init?: RequestInit) => {
    const url = new URL(target);
    requests.push({ url, init });
    let body: unknown = "";
    let status = 200;
    if (url.pathname === "/api/catalog/head")
      body = { datasetVersionId: "catalog", assetDatasetVersionId: "assets" };
    else if (url.pathname === "/api/catalog/table-attributes") {
      if (init?.method === "POST") {
        status = valuesStatus;
        body = { values: {} };
      } else
        body = {
          version: 2,
          release: manifestRelease,
          kind: "hero",
          datasetVersionId: "catalog",
          resourceId: "table-attributes/2:revision",
          columns: [{ key: "armor" }, { key: "health" }],
        };
    } else if (url.pathname.startsWith("/api/catalog/")) body = { items: [] };
    return new Response(
      typeof body === "string" ? body : JSON.stringify(body),
      {
        status,
      },
    );
  });
  return requests;
}

it("prepares a bounded column read from the pinned manifest before browser assertions", async () => {
  const requests = serve();
  await warmBrowserOrigin("http://127.0.0.1:3000", ["heroes"]);
  const table = requests.filter(
    ({ url }) => url.pathname === "/api/catalog/table-attributes",
  );
  expect(table.map(({ init }) => init?.method ?? "GET")).toEqual([
    "GET",
    "POST",
  ]);
  expect(
    table.every(({ url }) => url.searchParams.get("release") === "c:catalog"),
  ).toBe(true);
  expect(JSON.parse(String(table[1].init?.body))).toEqual({
    resourceId: "table-attributes/2:revision",
    columns: ["armor"],
  });
  for (const path of [
    "/api/catalog/head",
    "/api/catalog/heroes",
    "/api/catalog/abilities",
  ]) {
    expect(requests.filter(({ url }) => url.pathname === path)).toHaveLength(1);
  }
  expect(
    requests
      .filter(({ url }) => url.pathname === "/api/catalog/replica")
      .map(({ init }) => {
        const body = JSON.parse(String(init?.body));
        return `${body.entity}/${body.locale}`;
      })
      .sort(),
  ).toEqual(["abilities/en", "abilities/zh-CN", "heroes/en", "heroes/zh-CN"]);
});

it("does not mark mismatched or failed table preparation ready", async () => {
  const requests = serve("c:other");
  await expect(
    warmBrowserOrigin("http://127.0.0.1:3000", ["heroes"]),
  ).rejects.toThrow("invalid identity");
  expect(
    requests.some(
      ({ url, init }) =>
        url.pathname.endsWith("table-attributes") && init?.method === "POST",
    ),
  ).toBe(false);
  serve("c:catalog", 503);
  await expect(
    warmBrowserOrigin("http://127.0.0.1:3000", ["heroes"]),
  ).rejects.toThrow("table values: 503");
});
