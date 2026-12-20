// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import Link from "next/link";
import { afterEach, expect, it, vi } from "vitest";

const renders = vi.hoisted(() => new Map<string, number>());
vi.mock("next/link", () => ({
  default: ({
    prefetch,
    href,
    ...props
  }: ComponentProps<"a"> & { prefetch?: boolean }) => {
    renders.set(href!, (renders.get(href!) ?? 0) + 1);
    return <a href={href} data-prefetch={String(prefetch)} {...props} />;
  },
}));
import { HoverTooltip } from "@/components/ui/hover-tooltip";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  renders.clear();
});

it("opens a help button without navigation and keeps source links keyboard-accessible", () => {
  render(
    <HoverTooltip content={<a href="https://example.com/source">来源</a>}>
      版本说明
    </HoverTooltip>,
  );
  const help = screen.getByRole("button", { name: "版本说明" });
  fireEvent.click(help);
  expect(screen.getByRole("tooltip")).toBeTruthy();
  expect(renders.size).toBe(0);
  const source = screen.getByRole("link", { name: "来源" });
  fireEvent.blur(help, { relatedTarget: source });
  fireEvent.focus(source);
  expect(screen.getByRole("tooltip")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("updates only the previous and next anchor across a dense catalog", () => {
  render(
    <>
      {Array.from({ length: 200 }, (_, i) => (
        <HoverTooltip key={i} href={`/heroes/${i}`} content={`Details ${i}`}>
          Hero {i}
        </HoverTooltip>
      ))}
    </>,
  );
  renders.clear();
  fireEvent.focus(screen.getByText("Hero 0"));
  expect([...renders.keys()]).toEqual(["/heroes/0?lang=zh-CN"]);
  renders.clear();
  fireEvent.focus(screen.getByText("Hero 1"));
  expect([...renders.keys()].sort()).toEqual([
    "/heroes/0?lang=zh-CN",
    "/heroes/1?lang=zh-CN",
  ]);
  expect(screen.getAllByRole("tooltip")).toHaveLength(1);
  expect(screen.getByRole("tooltip").textContent).toBe("Details 1");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("prefetches only a settled active anchor and cancels a quick pass", () => {
  vi.useFakeTimers();
  render(
    <>
      <HoverTooltip href="/heroes/one" content="One">
        First
      </HoverTooltip>
      <HoverTooltip href="/heroes/two" content="Two">
        Second
      </HoverTooltip>
    </>,
  );
  const first = screen.getByText("First");
  const second = screen.getByText("Second");
  fireEvent.focus(first);
  act(() => vi.advanceTimersByTime(60));
  fireEvent.focus(second);
  act(() => vi.advanceTimersByTime(120));
  expect(first.getAttribute("data-prefetch")).toBe("false");
  expect(second.getAttribute("data-prefetch")).toBe("true");
  fireEvent.blur(second);
  expect(second.getAttribute("data-prefetch")).toBe("false");
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.focus(second);
  act(() => vi.advanceTimersByTime(119));
  expect(second.getAttribute("data-prefetch")).toBe("false");
  act(() => vi.advanceTimersByTime(1));
  expect(second.getAttribute("data-prefetch")).toBe("true");
});

it.each(["pointer", "enter", "click"])(
  "drops the queued prefetch when %s activates the link, then allows a new visit",
  (input) => {
    vi.useFakeTimers();
    const clicked = vi.fn();
    render(
      <HoverTooltip
        href="/heroes/axe"
        content="Details"
        linkProps={{
          onClick: (event) => {
            event.preventDefault();
            clicked();
          },
        }}
      >
        <span>Axe</span>
      </HoverTooltip>,
    );
    const link = screen.getByRole("link");
    fireEvent.focus(link);
    act(() => vi.advanceTimersByTime(75));
    if (input === "pointer") fireEvent.pointerDown(screen.getByText("Axe"));
    if (input === "enter") fireEvent.keyDown(link, { key: "Enter" });
    if (input === "click") {
      fireEvent.click(screen.getByText("Axe"));
      expect(clicked).toHaveBeenCalledOnce();
    }
    act(() => vi.advanceTimersByTime(850));
    expect(link.getAttribute("data-prefetch")).toBe("false");
    expect(screen.getByRole("tooltip").textContent).toBe("Details");
    fireEvent.blur(link);
    fireEvent.focus(link);
    act(() => vi.advanceTimersByTime(120));
    expect(link.getAttribute("data-prefetch")).toBe("true");
  },
);

it("does not transfer dwell time to a replacement destination", () => {
  vi.useFakeTimers();
  const card = (href: string) => (
    <HoverTooltip href={href} content="Details">
      Hero
    </HoverTooltip>
  );
  const { rerender } = render(card("/heroes/axe"));
  const link = screen.getByRole("link");
  fireEvent.focus(link);
  act(() => vi.advanceTimersByTime(120));
  expect(link.getAttribute("data-prefetch")).toBe("true");
  rerender(card("/heroes/tiny"));
  expect(link.getAttribute("data-prefetch")).toBe("false");
  act(() => vi.advanceTimersByTime(120));
  expect(link.getAttribute("data-prefetch")).toBe("true");
});

it("keeps the parent card mounted while navigating a nested attribute card and closes one layer per Escape", () => {
  render(
    <HoverTooltip
      content={
        <HoverTooltip
          content={<Link href="/attributes/cooldown">Attribute details</Link>}
        >
          Cooldown
        </HoverTooltip>
      }
    >
      Ability
    </HoverTooltip>,
  );
  act(() => screen.getByRole("button", { name: "Ability" }).focus());
  const parent = screen.getByRole("tooltip");
  act(() => screen.getByRole("button", { name: "Cooldown" }).focus());
  expect(screen.getAllByRole("tooltip")).toHaveLength(2);
  const link = screen.getByRole("link", { name: "Attribute details" });
  fireEvent.pointerDown(link);
  act(() => link.focus());
  expect(parent.isConnected).toBe(true);
  expect(screen.getAllByRole("tooltip")).toHaveLength(2);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.getAllByRole("tooltip")).toEqual([parent]);
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Cooldown" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Ability" }),
  );
});

it("starts below the right edge and keeps a growing card inside the viewport", () => {
  vi.useFakeTimers();
  let resize: () => void = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
    setTimeout(() => callback(0), 16),
  );
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  let width = 120;
  let height = 100;
  let triggerTop = 600;
  render(<HoverTooltip content="Asynchronous details">Details</HoverTooltip>);
  const anchor = screen.getByRole("button", { name: "Details" });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this === anchor
        ? new DOMRect(800, triggerTop, 60, 20)
        : new DOMRect(0, 0, width, height);
    },
  );
  fireEvent.focus(anchor);
  const panel = screen.getByRole("tooltip");
  expect(panel.style.left).toBe("860px");
  expect(panel.style.top).toBe("626px");
  width = 240.03125;
  act(() => {
    resize();
    vi.advanceTimersByTime(20);
  });
  expect(panel.style.left).toBe("775.96875px");
  expect(panel.style.top).toBe("626px");
  width = 500;
  height = 400;
  act(() => {
    resize();
    vi.advanceTimersByTime(20);
  });
  expect(panel.style.left).toBe("516px");
  expect(panel.style.top).toBe("194px");
  // Pinned evidence can arrive after the trigger has left either viewport edge.
  triggerTop = -210;
  height = 750;
  act(() => {
    resize();
    vi.advanceTimersByTime(20);
  });
  expect(panel.style.top).toBe("8px");
  triggerTop = 1020;
  height = 300;
  act(() => {
    resize();
    vi.advanceTimersByTime(20);
  });
  expect(panel.style.top).toBe("460px");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(disconnect).toHaveBeenCalledOnce();
});

it("shows item details on focus but closes them when the same trigger opens a picker", () => {
  const choose = vi.fn();
  render(
    <HoverTooltip
      openOnClick={false}
      buttonProps={{ onClick: choose, "aria-haspopup": "dialog" }}
      content="Item details"
    >
      Equipment
    </HoverTooltip>,
  );
  const trigger = screen.getByRole("button", { name: "Equipment" });
  fireEvent.focus(trigger);
  expect(screen.getByRole("tooltip").textContent).toBe("Item details");
  fireEvent.click(trigger);
  expect(choose).toHaveBeenCalledOnce();
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
});
