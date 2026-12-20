// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  GroupedTable,
  type GroupedTableColumn,
} from "@/components/ui/grouped-table";
import { DataTable, TableCell } from "@/components/ui/data-table";

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        if (target.hasAttribute("data-infinite-boundary"))
          queueMicrotask(() =>
            this.callback(
              [{ target, isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            ),
          );
      }
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(0), 0),
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) =>
    window.clearTimeout(id),
  );
  vi.stubGlobal("scrollBy", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(["pointerDown", "click", "keyDown", "input"] as const)(
  "defers offscreen roster cells on %s and fills the viewport on the next frame",
  (event) => {
    const pending = new Map<number, FrameRequestCallback>();
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      pending.set(++id, callback);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (frame: number) =>
      pending.delete(frame),
    );
    const frame = () =>
      act(() => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(0);
      });
    const rows = Array.from({ length: 48 }, (_, i) => String(i));
    const display = vi.fn((key: string) => key);
    const { container } = render(
      <GroupedTable
        liveBlock
        groups={[{ key: "heroes", rows }]}
        columns={[{ key: "name", header: "Name", render: display }]}
        label="Roster"
        identity="roster"
        rowKey={(row: string) => row}
      />,
    );
    const boundary = container.querySelector<HTMLElement>(
      '[data-infinite-list-sentinel="after"]',
    )!;
    const position = vi.spyOn(boundary, "getBoundingClientRect");
    position.mockReturnValue({ top: window.innerHeight + 100 } as DOMRect);
    fireEvent[event](screen.getByRole("table"));
    frame();
    expect(screen.getAllByRole("cell")).toHaveLength(32);
    expect(display.mock.calls.some(([key]) => key === "47")).toBe(false);
    position.mockReturnValue({ top: window.innerHeight - 10 } as DOMRect);
    fireEvent.scroll(window);
    frame();
    expect(screen.getAllByRole("cell")).toHaveLength(48);
    expect(screen.getByRole("cell", { name: "47" })).toBeTruthy();
  },
);

it("refreshes a matching prefix in place and starts fresh for a changed query or order", async () => {
  const table = (revision: string, keys: string[], query = "role") => (
    <GroupedTable
      groups={keys.map((key) => ({ key, rows: [key] }))}
      columns={[
        {
          key: "name",
          header: "Name",
          render: (row: string) => <button>{row + revision}</button>,
        },
      ]}
      identity={revision}
      windowIdentity={query}
      label="Abilities"
      rowKey={(row: string) => row}
    />
  );
  const { rerender } = render(table("1", ["a", "b"]));
  const first = screen.getByText("a1");
  const second = await screen.findByText("b1");
  second.focus();
  rerender(table("2", ["a", "b", "c"]));
  expect(screen.getByText("b2")).toBe(second);
  expect(document.activeElement).toBe(second);
  expect(await screen.findByText("c2")).toBeTruthy();
  expect(screen.queryByText("b1")).toBeNull();

  rerender(table("3", ["a", "c", "b"]));
  const reordered = screen.getByText("a3");
  expect(reordered).not.toBe(first);
  expect(screen.queryByText("b2")).toBeNull();
  rerender(table("4", ["a", "c", "b"], "another role"));
  expect(screen.getByText("a4")).not.toBe(reordered);
});

it("restores wide row heights without measuring each row during unmount", () => {
  const observers = new Map<Element, ResizeObserverCallback>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(node: Element) {
        observers.set(node, this.callback);
      }
      unobserve(node: Element) {
        observers.delete(node);
      }
      disconnect() {}
    },
  );
  const table = (identity: string) => (
    <GroupedTable
      windowColumns
      groups={[{ key: "items", rows: [identity] }]}
      columns={Array.from({ length: 70 }, (_, i) => ({
        key: String(i),
        header: String(i),
        render: (row: string) => row,
      }))}
      identity={identity}
      rowHeightIdentity="items"
      label="Items"
      rowKey={(row: string) => row}
    />
  );
  const { container, rerender } = render(table("item1"));
  const first = container.querySelector<HTMLTableRowElement>(
    "tr[data-height-key]",
  )!;
  const measure = vi.spyOn(first, "getBoundingClientRect");
  observers.get(first)!(
    [
      {
        target: first,
        borderBoxSize: [{ blockSize: 57.3 }],
      } as unknown as ResizeObserverEntry,
    ],
    {} as ResizeObserver,
  );
  rerender(table("item2"));
  expect(measure).not.toHaveBeenCalled();
  expect(observers.has(first)).toBe(false);
  rerender(table("item1"));
  expect(
    container.querySelector<HTMLTableRowElement>("tr[data-height-key]")!.style
      .height,
  ).toBe("58px");
});

it("windows wide catalog columns while preserving frozen cells and clipped horizontal merges", async () => {
  type Row = { key: string };
  type Group = { key: string; rows: Row[] };
  const renderHeader = vi.fn((index: number) => `Column ${index}`);
  const mergeKey = vi.fn((index: number) => (index < 99 ? "empty" : undefined));
  const columns: GroupedTableColumn<Group, Row>[] = Array.from(
    { length: 100 },
    (_, index) => ({
      key: `c${index}`,
      header: `Label ${index}`,
      renderHeader: () => renderHeader(index),
      width: 100,
      mergeKey: () => mergeKey(index),
      render: () =>
        index === 0 ? "Frozen object" : index === 99 ? "Last value" : "—",
    }),
  );
  const { container } = render(
    <GroupedTable
      groups={[{ key: "one", rows: [{ key: "one" }] }]}
      columns={columns}
      identity="wide"
      label="Wide catalog"
      rowKey={(row) => row.key}
      frozenCount={1}
      windowColumns
    />,
  );
  const table = screen.getByRole("table");
  expect(table.getAttribute("aria-colcount")).toBe("100");
  expect(screen.queryByRole("columnheader", { name: "Column 99" })).toBeNull();
  expect(renderHeader).not.toHaveBeenCalledWith(99);
  expect(mergeKey).not.toHaveBeenCalledWith(99);
  expect(screen.getByText("—")).toBeTruthy();
  expect(renderHeader).toHaveBeenCalledWith(0);
  expect(screen.getByText("Frozen object")).toBeTruthy();
  const scroll = container.querySelector<HTMLElement>("[data-column-window]")!;
  scroll.scrollLeft = 9800;
  fireEvent.scroll(scroll);
  await waitFor(() =>
    expect(
      screen.getByRole("columnheader", { name: "Column 99" }),
    ).toBeTruthy(),
  );
  expect(screen.getByText("Last value")).toBeTruthy();
  expect(renderHeader).toHaveBeenCalledWith(99);
  expect(mergeKey).toHaveBeenCalledWith(99);
  expect(screen.getByText("Frozen object")).toBeTruthy();
  expect(screen.getAllByRole("columnheader").length).toBeLessThan(20);
  const row = table.querySelector<HTMLTableRowElement>(
    "tr[data-infinite-list-item]",
  )!;
  expect([...row.cells].reduce((sum, cell) => sum + cell.colSpan, 0)).toBe(100);
  const clipped = row.querySelector<HTMLTableCellElement>(
    '[data-table-column="c1"]',
  )!;
  expect(Number(clipped.getAttribute("aria-colindex"))).toBeGreaterThan(90);
  expect(clipped.textContent).toBe("—");
});

it("renders multiple arbitrary items and property rows, then rebuilds merged cells after filtering", async () => {
  type Row = { key: string; value: number };
  type Group = { key: string; name: string; rows: Row[] };
  const groups: Group[] = [
    {
      key: "a",
      name: "Item A",
      rows: [
        { key: "weight", value: 10 },
        { key: "cost", value: 20 },
      ],
    },
    {
      key: "b",
      name: "Item B",
      rows: [
        { key: "weight", value: 30 },
        { key: "cost", value: 40 },
        { key: "stock", value: 50 },
      ],
    },
    { key: "empty", name: "Empty item", rows: [] },
  ];
  const columns: GroupedTableColumn<Group, Row>[] = [
    {
      key: "item",
      header: "Item",
      merged: true,
      render: (_row, group) => group.name,
    },
    { key: "property", header: "Property", render: (row) => row.key },
    { key: "value", header: "Value", render: (row) => row.value },
  ];
  const props = {
    columns,
    label: "Item properties",
    rowKey: (row: Row) => row.key,
  };
  const { rerender } = render(
    <GroupedTable {...props} groups={groups} identity="all" />,
  );
  await waitFor(() => expect(screen.getAllByRole("rowheader")).toHaveLength(2));
  const table = screen.getByRole("table", { name: "Item properties" });
  expect(
    screen.getByRole("rowheader", { name: "Item A" }).getAttribute("rowspan"),
  ).toBe("2");
  expect(
    screen.getByRole("rowheader", { name: "Item B" }).getAttribute("rowspan"),
  ).toBe("3");
  expect(table.querySelectorAll("[data-infinite-list-item]")).toHaveLength(5);
  expect(table.querySelectorAll("[data-table-merged-content]")).toHaveLength(2);
  expect(screen.queryByText("Empty item")).toBeNull();
  rerender(
    <GroupedTable {...props} groups={[groups[1]]} identity="filtered" />,
  );
  await waitFor(() => expect(screen.queryByText("Item A")).toBeNull());
  expect(table.querySelectorAll("[data-infinite-list-item]")).toHaveLength(3);
  expect(table.querySelectorAll("[data-table-merged-content]")).toHaveLength(1);
});

it("applies the same merged-cell contract to plain tables, including span-to-end cells", () => {
  const { container } = render(
    <DataTable aria-label="Plain table">
      <tbody>
        <tr>
          <TableCell as="th" scope="rowgroup" rowSpan={0}>
            Group
          </TableCell>
          <TableCell>First property</TableCell>
        </tr>
        <tr>
          <TableCell>Second property</TableCell>
        </tr>
      </tbody>
    </DataTable>,
  );
  expect(screen.getByRole("rowheader").getAttribute("rowspan")).toBe("0");
  expect(
    container.querySelectorAll("[data-table-merged-content]"),
  ).toHaveLength(1);
  expect(screen.getAllByRole("cell")).toHaveLength(2);
});

it("merges identical values horizontally and across groups without splitting their virtual block", async () => {
  type Row = { key: string; before: string; after: string; target: string };
  type Group = { key: string; rows: Row[] };
  const groups: Group[] = [
    {
      key: "a",
      rows: [
        { key: "unchanged", before: "10", after: "10", target: "first" },
        { key: "changed", before: "20", after: "30", target: "second" },
      ],
    },
    {
      key: "b",
      rows: [{ key: "changed", before: "20", after: "40", target: "third" }],
    },
  ];
  const columns: GroupedTableColumn<Group, Row>[] = [
    {
      key: "owner",
      header: "Owner",
      merged: true,
      render: (_row, group) => group.key,
    },
    {
      key: "before",
      header: "Before",
      mergeKey: (row) => row.before,
      render: (row) => row.before,
    },
    {
      key: "after",
      header: "After",
      mergeKey: (row) => row.after,
      render: (row) => row.after,
    },
    {
      key: "source",
      header: "Source",
      mergeKey: (row) => row.target,
      render: () => "Source",
    },
  ];
  const props = {
    columns,
    rowKey: (row: Row) => row.key,
    label: "Merged values",
  };
  const { rerender } = render(
    <GroupedTable {...props} groups={groups} identity="all-values" />,
  );
  await waitFor(() => expect(screen.getAllByRole("rowheader")).toHaveLength(2));
  const table = screen.getByRole("table");
  expect(screen.getByRole("cell", { name: "10" }).getAttribute("colspan")).toBe(
    "2",
  );
  expect(screen.getByRole("cell", { name: "20" }).getAttribute("rowspan")).toBe(
    "2",
  );
  expect(screen.getAllByRole("cell", { name: "Source" })).toHaveLength(3);
  expect(table.querySelectorAll("[data-infinite-list-chunk]")).toHaveLength(1);
  expect(table.querySelectorAll("[data-infinite-list-item]")).toHaveLength(3);
  rerender(<GroupedTable {...props} groups={[groups[1]]} identity="only-b" />);
  await waitFor(() =>
    expect(screen.queryByRole("cell", { name: "10" })).toBeNull(),
  );
  expect(screen.getByRole("cell", { name: "20" }).getAttribute("rowspan")).toBe(
    "1",
  );
});

it("partitions non-rectangular equal regions without dropping or overlapping values", async () => {
  const { tableCellSpans } = await import("@/components/ui/table-cell-spans");
  expect(
    tableCellSpans([
      ["same", "same"],
      ["same", "different"],
    ]),
  ).toEqual([
    [{ rowSpan: 1, colSpan: 2 }, null],
    [
      { rowSpan: 1, colSpan: 1 },
      { rowSpan: 1, colSpan: 1 },
    ],
  ]);
  expect(
    tableCellSpans(
      [
        ["same", "same"],
        ["same", "different"],
      ],
      [true],
    ),
  ).toEqual([
    [
      { rowSpan: 2, colSpan: 1 },
      { rowSpan: 1, colSpan: 1 },
    ],
    [null, { rowSpan: 1, colSpan: 1 }],
  ]);
});

it("splits equal values at the frozen boundary and keeps rowSpan columns aligned", async () => {
  const groups = [{ key: "a", rows: [{ key: "a1" }, { key: "a2" }] }];
  type Row = { key: string };
  const columns: GroupedTableColumn<(typeof groups)[number], Row>[] = [
    { key: "owner", header: "Owner", merged: true, render: () => "Owner A" },
    {
      key: "before",
      header: "Before",
      mergeKey: () => "same",
      render: () => "10",
    },
    {
      key: "after",
      header: "After",
      mergeKey: () => "same",
      render: () => "10",
    },
  ];
  const props = {
    groups,
    columns,
    identity: "freeze",
    label: "Freeze test",
    rowKey: (row: Row) => row.key,
  };
  const { rerender } = render(<GroupedTable {...props} frozenCount={2} />);
  await waitFor(() =>
    expect(screen.getAllByRole("cell", { name: "10" })).toHaveLength(2),
  );
  const values = screen.getAllByRole("cell", { name: "10" });
  await waitFor(() =>
    expect(values[0].hasAttribute("data-table-frozen")).toBe(true),
  );
  expect(values[0].getAttribute("colspan")).toBe("1");
  expect(values[1].hasAttribute("data-table-frozen")).toBe(false);
  expect(screen.getByRole("rowheader").getAttribute("rowspan")).toBe("2");
  rerender(<GroupedTable {...props} frozenCount={1} />);
  await waitFor(() =>
    expect(screen.getAllByRole("cell", { name: "10" })).toHaveLength(1),
  );
  expect(screen.getByRole("cell", { name: "10" }).getAttribute("colspan")).toBe(
    "2",
  );
});
