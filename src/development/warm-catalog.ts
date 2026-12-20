/** The dev server compiles browser chunks separately from the route HTML. */
export async function warmPageScripts(
  html: string,
  warmed: Set<string>,
  read: (path: string) => Promise<Response>,
) {
  for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gu)) {
    const source = match[1];
    if (!source.startsWith("/_next/static/chunks/") || warmed.has(source))
      continue;
    await (await read(source)).arrayBuffer();
    warmed.add(source);
  }
}

/** Compile the shared catalog routes before marking the dev workbench ready.
 * Cold compilation during an in-flight navigation can delay the first visit. This
 * is bounded, read-only warmup; it never creates or publishes game data. */
export async function warmCatalogRoutes(
  origin: string,
  signal?: AbortSignal,
): Promise<void> {
  const read = async (path: string, init?: RequestInit) => {
    const response = await fetch(`${origin}${path}`, {
      ...init,
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        : AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`Catalog warmup ${path}: ${response.status}`);
    return response;
  };
  let head: { datasetVersionId: string; assetDatasetVersionId: string } | null =
    null;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      head = await (await read("/api/catalog/head")).json();
      break;
    } catch (error) {
      signal?.throwIfAborted();
      if (Date.now() + 500 >= deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  const warmed = new Set<string>();
  const query = head
    ? "?" +
      new URLSearchParams({
        release: "c:" + head.datasetVersionId,
        lang: "zh-CN",
      })
    : "";
  const page = async (path: string, search = query) => {
    const html = await (await read(path + search)).text();
    await warmPageScripts(html, warmed, read);
    return html;
  };
  for (const entity of ["heroes", "abilities"] as const) {
    await page(`/${entity}`);
    if (!head) continue;
    const first = (await (
      await read(`/api/catalog/${entity}${query}`)
    ).json()) as {
      items: Array<{ slug?: string; internalName?: string }>;
    };
    const id =
      entity === "heroes" ? first.items[0]?.slug : first.items[0]?.internalName;
    if (id) await page(`/${entity}/${encodeURIComponent(id)}`);
    await (
      await read("/api/catalog/replica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...head, entity, locale: "zh-CN", known: [] }),
      })
    ).arrayBuffer();
  }
  if (!head) return;
  // Stick to the current release and at most one visible detail for each
  // catalog. Never follow arbitrary links embedded in the rendered content.
  const failures: unknown[] = [];
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      signal?.throwIfAborted();
      await work();
    } catch (error) {
      signal?.throwIfAborted();
      failures.push(error);
    }
  };
  for (const entity of ["units", "items", "attributes"]) {
    await attempt(async () => {
      const html = await page("/" + entity);
      const detail = new RegExp(
        `href="/${entity}/([a-zA-Z0-9_~-]+)(?:[?"])`,
        "u",
      ).exec(html);
      if (detail) await page(`/${entity}/${detail[1]}`);
    });
  }
  await attempt(async () => {
    const html = await page("/map");
    const overview =
      /href="(\/map\/assets\/overview\.webp\?v=[a-f0-9]{64}(?:&amp;version=[A-Za-z0-9._-]+)?&amp;size=\d+)"/u.exec(
        html,
      );
    if (overview)
      await (await read(overview[1].replaceAll("&amp;", "&"))).arrayBuffer();
  });
  for (const route of ["/changes", "/research"])
    await attempt(() => page(route));
  // The local inspector is independent of the selected game release. Compile
  // its shell and client code, leaving record requests to the open page.
  await attempt(() => page("/dev/database", ""));
  await attempt(async () =>
    (await read("/api/catalog/search" + query + "&q=axe")).arrayBuffer(),
  );
  await attempt(async () =>
    (await read("/api/attributes" + query + "&scope=common")).arrayBuffer(),
  );
  if (failures.length)
    throw new AggregateError(
      failures,
      `${failures.length} optional routes could not be warmed: ${String(failures[0])}`,
    );
}
