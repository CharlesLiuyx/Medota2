// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { Suspense, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  useCatalogAttributeValues,
  useCatalogTableAttributes,
} from "@/components/use-catalog-table-attributes";
import { DeferredResource } from "@/components/deferred-resource";
import {
  HeroBuildProvider,
  useHeroBuild,
} from "@/components/hero-build-provider";
import { INVENTORY_ADAPTER_VERSION } from "@/domain/hero-inventory";
import { AttributeCatalog } from "@/components/attribute-catalog";
import { OwnerAttributeList } from "@/components/owner-attribute-list";
import { CatalogSearch } from "@/components/catalog-search";
import { ReleaseNavigation } from "@/components/release-navigation";
import { CatalogViewSwitch } from "@/components/catalog-view-switch";
import { LocaleProvider } from "@/i18n/provider";
import { browserResources, resourceKey } from "@/browser/resources";
import { persistResource } from "@/browser/persistent-resources";
import type { CatalogAttributeManifest } from "@/presentation/catalog-table-columns";
import type { ListSlice } from "@/domain/infinite-list";
import type { AttributeSummary } from "@/domain/attributes";

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams("release=c:test"),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => navigation.params,
  usePathname: () => "/attributes",
  useRouter: () => ({ refresh: navigation.refresh }),
}));
vi.mock("@/browser/persistent-resources", () => ({
  readPersistentResource: async () => undefined,
  persistResource: vi.fn(async () => undefined),
}));
vi.mock("@/components/infinite-list", () => ({
  InfiniteList: ({
    source,
  }: {
    source: { initialSlice: { items: { id: string }[] } };
  }) => (
    <output data-testid="slice">
      {source.initialSlice.items.map((item) => item.id).join(",")}
    </output>
  ),
}));

let serial = 0;
beforeEach(() => {
  window.history.replaceState(null, "", "/heroes?release=c:test");
  navigation.params = new URLSearchParams("release=c:test");
  navigation.refresh.mockClear();
  vi.mocked(persistResource).mockClear();
  Object.assign(document.documentElement.dataset, {
    environmentVerification: "verified",
    environment: "development",
    dataClass: "sandbox",
    environmentRun: `test-${serial++}`,
    environmentFingerprint: "safe",
  });
});

it("applies view changes before the next frame and never writes over newer filters or history", () => {
  const frames = new Map<number, FrameRequestCallback>();
  let sequence = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++sequence, callback);
    return sequence;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  const paint = () =>
    act(() => {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach((callback) => callback(0));
    });
  render(
    <LocaleProvider initialLocale="zh-CN">
      <CatalogViewSwitch />
    </LocaleProvider>,
  );
  const table = screen.getByRole("button", { name: "表格视图" });
  window.history.replaceState(null, "", "/heroes?release=c:test&q=axe");
  fireEvent.click(table);
  expect(
    Object.fromEntries(new URLSearchParams(window.location.search)),
  ).toEqual({
    release: "c:test",
    q: "axe",
    view: "table",
  });
  fireEvent.click(screen.getByRole("button", { name: "网格视图" }));
  expect(window.location.search).toBe("?release=c%3Atest&q=axe");
  fireEvent.click(table);
  expect(new URLSearchParams(window.location.search).get("view")).toBe("table");
  paint();
  window.history.replaceState(null, "", "/items?release=c:other&q=blink");
  paint();
  expect(window.location.pathname + window.location.search).toBe(
    "/items?release=c:other&q=blink",
  );
  fireEvent.click(table);
  window.history.replaceState(null, "", "/items?release=c:other&q=blink");
  act(() => window.dispatchEvent(new PopStateEvent("popstate")));
  paint();
  paint();
  expect(window.location.search).toBe("?release=c:other&q=blink");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function response(body: unknown, status = 200, environment = "development") {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "x-medota2-environment-verification": "verified",
      "x-medota2-environment": environment,
      "x-medota2-data-class": "sandbox",
      "x-medota2-run-id": document.documentElement.dataset.environmentRun!,
      "x-medota2-database-fingerprint": "safe",
    },
  });
}
const manifest = (resourceId: string): CatalogAttributeManifest => ({
  version: 2,
  release: "c:test",
  datasetVersionId: "test",
  resourceId,
  kind: "hero",
  columns: [],
});

it("shares raw columns across skill levels and keeps each calculated column separate", async () => {
  const descriptor = { ...manifest("spells"), kind: "ability" as const };
  const requests: Array<{
    columns: string[];
    calculationLevel: number | "max";
  }> = [];
  const fetcher = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    requests.push(body);
    return response({
      version: 2,
      resourceId: descriptor.resourceId,
      loadedColumns: body.columns,
      calculationLevel: body.calculationLevel,
      values: {
        spell: {
          "calc:totalDamage": {
            role: "damage",
            level: body.calculationLevel === "max" ? 4 : body.calculationLevel,
            value: body.calculationLevel === "max" ? 800 : 200,
          },
          raw: ["1 / 2"],
        },
      },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  const view = renderHook(
    ({ level }: { level: 1 | "max" }) =>
      useCatalogAttributeValues(descriptor, ["calc:totalDamage", "raw"], level),
    { initialProps: { level: "max" as 1 | "max" } },
  );
  const score = () => view.result.current.values?.["calc:totalDamage"]?.spell;
  await waitFor(() => expect(score()).toMatchObject({ value: 800 }));
  view.rerender({ level: 1 });
  expect(score()).toBeUndefined();
  expect(view.result.current.values?.raw?.spell).toEqual(["1 / 2"]);
  await waitFor(() => expect(score()).toMatchObject({ value: 200 }));
  view.rerender({ level: "max" });
  expect(score()).toMatchObject({ value: 800 });
  expect(requests).toMatchObject([
    { columns: ["calc:totalDamage", "raw"], calculationLevel: "max" },
    { columns: ["calc:totalDamage"], calculationLevel: 1 },
  ]);
});

it("shares raw values but keeps the benchmark separate from fixed results at the same level", async () => {
  const manifestWithRatings = {
    ...manifest("methods"),
    kind: "ability" as const,
    benchmark: "7.42a" as const,
  };
  const fetcher = vi.fn(async (_url: string, options: RequestInit) => {
    const { columns, calculationLevel, calculationBasis, resourceId } =
      JSON.parse(String(options.body));
    const total =
      calculationBasis === "standard"
        ? { role: "damage", level: 3, value: 900 }
        : { role: "damage", reason: "damage" };
    return response({
      version: 2,
      resourceId,
      loadedColumns: columns,
      calculationLevel,
      calculationBasis,
      values: {
        spell: {
          "calc:totalDamage": total,
          ...(columns.includes("raw") ? { raw: ["0.9"] } : {}),
        },
      },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  const view = renderHook(
    ({ basis }: { basis: "standard" | "fixed" }) =>
      useCatalogAttributeValues(
        manifestWithRatings,
        ["calc:totalDamage", "raw"],
        "max",
        basis,
      ),
    { initialProps: { basis: "standard" as "standard" | "fixed" } },
  );
  const cell = () => view.result.current.values?.["calc:totalDamage"]?.spell;
  await waitFor(() => expect(cell()).toMatchObject({ value: 900 }));
  view.rerender({ basis: "fixed" });
  expect(cell()).toBeUndefined();
  expect(view.result.current.values?.raw?.spell).toEqual(["0.9"]);
  await waitFor(() => expect(cell()).toMatchObject({ reason: "damage" }));
  view.rerender({ basis: "standard" });
  expect(cell()).toMatchObject({ value: 900 });
  expect(
    fetcher.mock.calls.map(([, options]) => JSON.parse(String(options.body))),
  ).toMatchObject([
    { columns: ["calc:totalDamage", "raw"], calculationBasis: "standard" },
    { columns: ["calc:totalDamage"], calculationBasis: "fixed" },
  ]);
});

it("discards a response for the other rating basis before caching", async () => {
  const descriptor = {
    ...manifest("wrong-basis"),
    kind: "ability" as const,
    benchmark: "7.42a" as const,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      response({
        version: 2,
        resourceId: descriptor.resourceId,
        loadedColumns: ["calc:damage"],
        calculationLevel: "max",
        calculationBasis: "standard",
        values: {
          spell: { "calc:damage": { role: "damage", level: 4, value: 20 } },
        },
      }),
    ),
  );
  const view = renderHook(() =>
    useCatalogAttributeValues(descriptor, ["calc:damage"], "max", "fixed"),
  );
  await waitFor(() => expect(view.result.current.failed).toBe(true));
  expect(view.result.current.values?.["calc:damage"]).toBeUndefined();
});

it("rejects a mismatched calculation level before persisting any values", async () => {
  const descriptor = { ...manifest("wrong-level"), kind: "ability" as const };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      response({
        version: 2,
        resourceId: descriptor.resourceId,
        loadedColumns: ["calc:damage"],
        calculationLevel: "max",
        values: {
          spell: { "calc:damage": { role: "damage", level: 4, value: 42 } },
        },
      }),
    ),
  );
  const view = renderHook(() =>
    useCatalogAttributeValues(descriptor, ["calc:damage"], 1),
  );
  await waitFor(() => expect(view.result.current.failed).toBe(true));
  expect(view.result.current.loaded?.has("calc:damage")).toBe(false);
  expect(persistResource).not.toHaveBeenCalled();
});

it("renders completed warm resources immediately and isolates a changed environment", async () => {
  const descriptor = manifest("warm");
  browserResources.set(
    resourceKey(["attribute-manifest/2", "c:test", "hero"]),
    descriptor,
  );
  browserResources.set(resourceKey(["warm", "armor"]), { axe: ["2"] });
  browserResources.set(resourceKey(["warm", "health"]), { axe: ["700"] });
  let respond: (value: Response) => void = () => {};
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        respond = resolve;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const renders: Array<{ id?: string; armor?: string[] }> = [];
  const view = renderHook(
    ({ columns }) => {
      const attributes = useCatalogTableAttributes("hero");
      const values = useCatalogAttributeValues(attributes.data, columns);
      const armor = values.values?.armor?.axe;
      if (armor !== undefined && !Array.isArray(armor))
        throw new Error("Expected raw armor values");
      renders.push({
        id: attributes.data?.resourceId,
        armor,
      });
      return { attributes, values };
    },
    { initialProps: { columns: ["armor"] } },
  );
  expect(renders[0]).toEqual({ id: "warm", armor: ["2"] });
  expect(fetcher).not.toHaveBeenCalled();
  view.rerender({ columns: ["armor", "health"] });
  expect(view.result.current.values.values?.health?.axe).toEqual(["700"]);
  expect(fetcher).not.toHaveBeenCalled();
  view.rerender({ columns: ["armor", "health", "mana"] });
  expect(view.result.current.values.values?.armor?.axe).toEqual(["2"]);
  expect(view.result.current.values.loaded?.has("mana")).toBe(false);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  await act(async () =>
    respond(
      response({
        version: 2,
        resourceId: "warm",
        loadedColumns: ["mana"],
        values: { axe: { mana: ["291"] } },
      }),
    ),
  );
  await waitFor(() =>
    expect(view.result.current.values.loaded?.has("mana")).toBe(true),
  );
  document.documentElement.dataset.environmentRun = `other-${serial++}`;
  view.rerender({ columns: ["armor"] });
  expect(view.result.current.attributes.data).toBeUndefined();
  expect(view.result.current.values.values).toBeUndefined();
});

it("clears a recovered cache error and keeps an in-flight result in its original environment", async () => {
  const descriptor = manifest("recovered");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("offline");
    }),
  );
  const view = renderHook(() =>
    useCatalogAttributeValues(descriptor, ["armor"]),
  );
  await waitFor(() => expect(view.result.current.failed).toBe(true));
  browserResources.set(resourceKey(["recovered", "armor"]), { axe: ["2"] });
  act(() => view.result.current.retry());
  expect(view.result.current.failed).toBe(false);
  expect(view.result.current.values?.armor?.axe).toEqual(["2"]);
  view.unmount();

  let finish: (value: unknown) => void = () => {};
  const body = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = response({});
  pending.json = body;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => pending),
  );
  const originalKey = resourceKey(["in-flight", "armor"]);
  const originalFamily = resourceKey(["attribute-column/2", "hero", "armor"]);
  const inFlight = manifest("in-flight");
  const next = renderHook(() => useCatalogAttributeValues(inFlight, ["armor"]));
  await waitFor(() => expect(body).toHaveBeenCalledTimes(1));
  document.documentElement.dataset.environmentRun = `new-${serial++}`;
  next.unmount();
  await act(async () =>
    finish({
      version: 2,
      resourceId: "in-flight",
      loadedColumns: ["armor"],
      values: { axe: { armor: ["3"] } },
    }),
  );
  await waitFor(() =>
    expect(persistResource).toHaveBeenCalledWith(originalKey, originalFamily, {
      axe: ["3"],
    }),
  );
  expect(
    browserResources.peek(resourceKey(["in-flight", "armor"])),
  ).toBeUndefined();
});

it.each(["manifest", "values"])(
  "keeps table controls interactive while rendering the incoming %s",
  async (stage) => {
    const descriptor = manifest("delayed");
    vi.stubGlobal("fetch", async (_url: string, options?: RequestInit) =>
      response(
        options?.method === "POST"
          ? {
              version: 2,
              resourceId: descriptor.resourceId,
              loadedColumns: ["armor"],
              values: { axe: { armor: ["3"] } },
            }
          : descriptor,
      ),
    );
    let resume!: () => void;
    const rendering = new Promise<void>((resolve) => {
      resume = resolve;
    });
    let suspended = false;
    let ready = false;
    function Table() {
      const [open, setOpen] = useState(false);
      const { data } = useCatalogTableAttributes("hero");
      const { loaded } = useCatalogAttributeValues(data, ["armor"]);
      if (!ready && (stage === "manifest" ? data : loaded?.has("armor"))) {
        suspended = true;
        throw rendering;
      }
      return (
        <button aria-expanded={open} onClick={() => setOpen(true)}>
          {loaded?.has("armor") ? "Ready" : "Columns"}
        </button>
      );
    }
    render(
      <Suspense fallback="Loading">
        <Table />
      </Suspense>,
    );
    await waitFor(() => expect(suspended).toBe(true));
    const button = screen.getByRole("button", { name: "Columns" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await act(async () => {
      ready = true;
      resume();
    });
    expect(await screen.findByRole("button", { name: "Ready" })).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
  },
);

it("shares column requests, retains all owners, and reloads a stale manifest before retry", async () => {
  let revision = "old";
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? response({}, 409)
      : response(manifest(revision)),
  );
  vi.stubGlobal("fetch", fetcher);
  const descriptor = renderHook(() => useCatalogTableAttributes("hero"));
  await waitFor(() =>
    expect(descriptor.result.current.data?.resourceId).toBe("old"),
  );
  const columns = renderHook(() =>
    useCatalogAttributeValues(descriptor.result.current.data, ["armor"]),
  );
  await waitFor(() => expect(columns.result.current.stale).toBe(true));
  revision = "new";
  act(() => descriptor.result.current.retry());
  await waitFor(() =>
    expect(descriptor.result.current.data?.resourceId).toBe("new"),
  );
  const load = vi.fn(async () =>
    response({
      version: 2,
      resourceId: "new",
      loadedColumns: ["armor"],
      values: { axe: { armor: ["2"] }, antimage: { armor: ["1"] } },
    }),
  );
  vi.stubGlobal("fetch", load);
  const currentManifest = manifest("new");
  const first = renderHook(() =>
    useCatalogAttributeValues(currentManifest, ["armor"]),
  );
  const second = renderHook(() =>
    useCatalogAttributeValues(currentManifest, ["armor"]),
  );
  await waitFor(() =>
    expect(first.result.current.loaded?.has("armor")).toBe(true),
  );
  await waitFor(() =>
    expect(second.result.current.loaded?.has("armor")).toBe(true),
  );
  expect(load).toHaveBeenCalledTimes(1);
  expect(first.result.current.values?.armor).toEqual({
    axe: ["2"],
    antimage: ["1"],
  });
});

it("cancels counts on a short visit and lets explicit filters take their place", async () => {
  const slice = {
    datasetVersionId: "test",
    items: [{ id: "strength" } as AttributeSummary],
    nextCursor: null,
    previousCursor: null,
  };
  const load = vi.fn(async () =>
    response({
      ...slice,
      items: [{ id: "armor" }],
      total: 1,
      totalAttributes: 2,
      missing: ["单位"],
    }),
  );
  vi.stubGlobal("fetch", load);
  const view = (
    <LocaleProvider initialLocale="zh-CN">
      <AttributeCatalog
        header="attributes"
        initialSlice={slice}
        version="test"
        deferReferences
      />
    </LocaleProvider>
  );
  vi.useFakeTimers();
  try {
    const quick = render(view);
    expect(screen.getByTestId("slice").textContent).toBe("strength");
    quick.unmount();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(load).not.toHaveBeenCalled();
    render(view);
    const input = screen.getByRole("textbox", { name: "搜索属性" });
    input.focus();
    fireEvent.change(input, { target: { value: "armor" } });
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(
      expect.stringContaining("q=armor"),
      expect.anything(),
    );
    expect(screen.getByTestId("slice").textContent).toBe("armor");
    expect(screen.getByText(/部分关联来源缺失/)).toBeTruthy();
    expect(document.activeElement).toBe(input);
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(load).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it("keeps the latest search and focus when the first attribute counts arrive late", async () => {
  const slice = (
    id: string,
  ): ListSlice<Omit<AttributeSummary, "searchText">> => ({
    datasetVersionId: "test",
    items: [{ id } as AttributeSummary],
    total: 1,
    nextCursor: null,
    previousCursor: null,
  });
  const initial = { slice: slice("strength"), totalAttributes: 2, missing: [] };
  let resolve!: (value: typeof initial) => void;
  const request = new Promise<typeof initial>((done) => {
    resolve = done;
  });
  const load = vi.fn(async () => response(slice("armor")));
  vi.stubGlobal("fetch", load);
  render(
    <LocaleProvider initialLocale="zh-CN">
      <AttributeCatalog
        header="attributes"
        initialSlice={initial.slice}
        version="test"
        request={request}
      />
    </LocaleProvider>,
  );
  const query = screen.getByRole<HTMLInputElement>("textbox", {
    name: "搜索属性",
  });
  query.focus();
  expect(screen.getByTestId("slice").textContent).toBe("strength");
  expect(
    browserResources.has(
      resourceKey([
        "attribute-summary/1",
        "test",
        "/api/attributes?q=&scope=common&release=c%3Atest",
      ]),
    ),
  ).toBe(false);
  fireEvent.change(query, { target: { value: "armor" } });
  await waitFor(() =>
    expect(screen.getByTestId("slice").textContent).toBe("armor"),
  );
  await act(async () => {
    resolve(initial);
    await request;
  });
  expect(document.activeElement).toBe(query);
  expect(query.value).toBe("armor");
  expect(screen.getByTestId("slice").textContent).toBe("armor");
  expect(load).toHaveBeenCalledTimes(1);
});

it("retries a shared inventory, reuses it across heroes and refuses another version", async () => {
  const commit = "f4c45719314754567cb4ef4fe343bbc790a311f4";
  const body = {
    dataset: "one",
    primary: "strength",
    revision: "abc",
    catalog: {
      supported: true,
      items: [],
      neutralTiers: [],
      statuses: [],
      source: { commit, adapterVersion: INVENTORY_ADAPTER_VERSION },
    },
  };
  const load = vi
    .fn(async () => response(body))
    .mockImplementationOnce(async () => response({}, 503));
  vi.stubGlobal("fetch", load);
  function Panel() {
    const build = useHeroBuild()!;
    return (
      <>
        {build.inventoryFailure}
        <output>{build.inventoryCatalog?.source.commit ?? "waiting"}</output>
      </>
    );
  }
  function view(hero: string, dataset = "one", inline = false) {
    const request = Promise.resolve({
      url: `/api/catalog/hero-inventory?dataset=${dataset}&primary=strength&v=abc`,
      catalogJson: inline ? JSON.stringify(body.catalog) : null,
      imageVersion: null,
    });
    return (
      <HeroBuildProvider
        key={hero + dataset}
        talents={[]}
        catalogVersion={dataset}
        heroSlug={hero}
        sourceCommit={commit}
        inventoryRequest={request}
      >
        <Panel />
      </HeroBuildProvider>
    );
  }
  const mounted = render(view("axe"));
  fireEvent.click(await screen.findByRole("button", { name: "重试" }));
  await screen.findByText(commit);
  expect(load).toHaveBeenCalledTimes(2);
  mounted.rerender(view("tiny"));
  await screen.findByText(commit);
  expect(load).toHaveBeenCalledTimes(2);
  mounted.rerender(view("tiny", "two"));
  await screen.findByRole("button", { name: "刷新页面" });
  expect(screen.queryByText(commit)).toBeNull();
  expect(load).toHaveBeenCalledTimes(3);
  mounted.rerender(view("pudge", "three", true));
  await screen.findByText(commit);
  mounted.rerender(view("axe", "three"));
  await screen.findByText(commit);
  expect(load).toHaveBeenCalledTimes(3);
});

it("reads references on open, reuses them and rejects a different owner", async () => {
  const payload = {
    release: "c:test",
    dataset: "test",
    kind: "hero",
    owner: "axe",
    references: [
      {
        id: "strength",
        field: "base",
        value: "25",
        zh: "力量",
        en: "Strength",
      },
    ],
  };
  const load = vi.fn(async () => response(payload));
  vi.stubGlobal("fetch", load);
  const view = (owner: string) => (
    <LocaleProvider initialLocale="zh-CN">
      <ReleaseNavigation index={{ defaultRelease: "c:test", releases: [] }}>
        <OwnerAttributeList kind="hero" dataset="test" owner={owner} />
      </ReleaseNavigation>
    </LocaleProvider>
  );
  const mounted = render(view("axe"));
  expect(load).not.toHaveBeenCalled();
  const toggle = () => fireEvent.click(screen.getByText(/完整属性引用/));
  toggle();
  const link = await screen.findByRole("link", { name: "力量" });
  expect(link.getAttribute("href")).toContain("release=c%3Atest");
  expect(screen.getByText("25")).toBeTruthy();
  toggle();
  await waitFor(() => expect(screen.queryByText("25")).toBeNull());
  toggle();
  await screen.findByText("25");
  expect(load).toHaveBeenCalledTimes(1);
  mounted.rerender(view("tiny"));
  toggle();
  await screen.findByRole("button", { name: "刷新页面" });
  expect(screen.queryByText("25")).toBeNull();
});

it("echoes attribute filters and keeps each edit before the router publishes its URL", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      response({
        datasetVersionId: "test",
        items: [],
        nextCursor: null,
        previousCursor: null,
        total: 0,
      }),
    ),
  );
  render(
    <LocaleProvider initialLocale="zh-CN">
      <AttributeCatalog
        header="attributes"
        initialSlice={{
          datasetVersionId: "test",
          items: [],
          nextCursor: null,
          previousCursor: null,
        }}
        version="test"
        totalAttributes={0}
      />
    </LocaleProvider>,
  );
  const box = screen.getByRole<HTMLInputElement>("checkbox", {
    name: "仅看名称",
  });
  const query = screen.getByRole("textbox", { name: "搜索属性" });
  fireEvent.click(box);
  expect(box.checked).toBe(true);
  fireEvent.change(query, { target: { value: "力量" } });
  expect(new URLSearchParams(window.location.search).get("namesOnly")).toBe(
    "1",
  );
  fireEvent.click(box);
  expect(box.checked).toBe(false);
  expect(new URLSearchParams(window.location.search).get("q")).toBe("力量");
  expect(navigation.params.toString()).toBe("release=c%3Atest");
  await screen.findByText("未找到属性，试试其他名称或范围。");
});

it("keeps an SSR query paired with its seed and rejects a response from another environment", async () => {
  const slice = (
    id: string,
  ): ListSlice<Omit<AttributeSummary, "searchText">> => ({
    datasetVersionId: "test",
    items: [{ id } as AttributeSummary],
    nextCursor: null,
    previousCursor: null,
    total: 1,
  });
  const element = (id: string) => (
    <LocaleProvider initialLocale="zh-CN">
      <AttributeCatalog
        header="attributes"
        initialSlice={slice(id)}
        version="test"
        totalAttributes={2}
      />
    </LocaleProvider>
  );
  const fetcher = vi.fn(async () => response(slice("B")));
  vi.stubGlobal("fetch", fetcher);
  const view = render(element("A"));
  expect(fetcher).not.toHaveBeenCalled();
  navigation.params.set("q", "B");
  view.rerender(element("A"));
  await waitFor(() =>
    expect(screen.getByTestId("slice").textContent).toBe("B"),
  );
  const initialKey = resourceKey([
    "attribute-summary/1",
    "test",
    "/api/attributes?q=&scope=common&release=c%3Atest",
  ]);
  browserResources.delete(initialKey);
  view.rerender(element("B"));
  navigation.params.delete("q");
  view.rerender(element("B"));
  await waitFor(() =>
    expect(screen.getByTestId("slice").textContent).toBe("A"),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response(slice("foreign"), 200, "other")),
  );
  navigation.params.set("q", "foreign");
  view.rerender(element("B"));
  await screen.findByRole("button", { name: "属性加载失败，点击重试" });
  expect(
    browserResources.has(
      resourceKey([
        "attribute-summary/1",
        "test",
        "/api/attributes?q=foreign&scope=common&release=c%3Atest",
      ]),
    ),
  ).toBe(false);
});

it("refreshes changed evidence and retries an ordinary network error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({}, 409)),
  );
  const view = render(
    <LocaleProvider initialLocale="zh-CN">
      <DeferredResource url="/evidence/old">{() => "data"}</DeferredResource>
    </LocaleProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "刷新页面" }));
  expect(navigation.refresh).toHaveBeenCalledTimes(1);
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(response({ value: "recovered" }));
  vi.stubGlobal("fetch", fetcher);
  view.rerender(
    <LocaleProvider initialLocale="zh-CN">
      <DeferredResource<{ value: string }> url="/evidence/new">
        {(data) => data.value}
      </DeferredResource>
    </LocaleProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "重试" }));
  await screen.findByText("recovered");
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it("prioritizes the latest search, aborts stale work and only reuses complete hits in the same release", async () => {
  const fetcher =
    vi.fn<(url: string, options: RequestInit) => Promise<Response>>();
  vi.stubGlobal("fetch", fetcher);
  const scroll = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollIntoView",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  const show = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal",
  );
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  const search = () => (
    <LocaleProvider initialLocale="zh-CN">
      <ReleaseNavigation index={{ defaultRelease: "c:test", releases: [] }}>
        <CatalogSearch />
      </ReleaseNavigation>
    </LocaleProvider>
  );
  const hit = (name: string, missing: string[] = [], release = "c:test") =>
    response({
      release,
      hits: [{ kind: "heroes", id: "axe", name, detail: "Axe" }],
      missing,
    });
  try {
    const { rerender } = render(search());
    fireEvent.click(screen.getByRole("button", { name: "全局搜索" }));
    const input = screen.getByRole("combobox", { name: "全局搜索" });
    const edit = (value: string) =>
      fireEvent.change(input, { target: { value } });
    let finish!: (response: Response) => void;
    const stale = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    fetcher.mockReturnValueOnce(stale).mockResolvedValueOnce(hit("斧王"));
    edit("a");
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    edit("axe");
    expect(fetcher.mock.calls[0][1].signal?.aborted).toBe(true);
    await screen.findByRole("option", { name: /斧王/ });
    await act(async () => finish(hit("旧结果")));
    expect(screen.queryByRole("option", { name: /旧结果/ })).toBeNull();
    edit("");
    expect(screen.queryByRole("option")).toBeNull();
    edit("axe");
    await screen.findByRole("option", { name: /斧王/ });
    expect(fetcher).toHaveBeenCalledTimes(2);
    fetcher
      .mockResolvedValueOnce(hit("部分命中", ["abilities"]))
      .mockResolvedValueOnce(hit("完整命中"));
    edit("other");
    await screen.findByRole("option", { name: /部分命中/ });
    edit("");
    edit("other");
    await screen.findByRole("option", { name: /完整命中/ });
    fetcher.mockResolvedValueOnce(hit("不同版本", [], "c:other"));
    navigation.params = new URLSearchParams("release=c:other");
    rerender(search());
    await screen.findByRole("option", { name: /不同版本/ });
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(fetcher.mock.calls[4][0]).toContain("release=c%3Aother");
  } finally {
    if (scroll)
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scroll);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    if (show)
      Object.defineProperty(HTMLDialogElement.prototype, "showModal", show);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  }
});
