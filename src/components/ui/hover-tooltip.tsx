"use client";

import {
  createContext,
  useContext,
  useMemo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  type ButtonHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import Link from "@/components/version-link";

const TooltipAncestors = createContext<readonly string[]>([]);
let activePath: readonly string[] = [];
const elements = new Map<
  string,
  () => { anchor: HTMLElement | null; panel: HTMLElement | null }
>();
let hoverSuppressed = false;
const listeners = new Map<string, Set<() => void>>();
function subscribe(id: string, listener: () => void) {
  let bucket = listeners.get(id);
  if (!bucket) listeners.set(id, (bucket = new Set()));
  bucket.add(listener);
  return () => {
    bucket.delete(listener);
    if (!bucket.size) listeners.delete(id);
  };
}
function setActive(path: readonly string[]) {
  if (activePath.at(-1) === path.at(-1)) return;
  const previous = activePath;
  activePath = path;
  // Only anchors whose visibility changed rerender; open parents remain mounted.
  for (const id of new Set([...previous, ...path])) {
    if (previous.includes(id) === path.includes(id)) continue;
    for (const listener of listeners.get(id) ?? []) listener();
  }
}
const serverSnapshot = () => false;
function close(id: string) {
  const index = activePath.indexOf(id);
  if (index >= 0) setActive(activePath.slice(0, index));
}
function insideBranch(id: string, target: EventTarget | null) {
  if (!(target instanceof Node)) return false;
  const index = activePath.indexOf(id);
  return (
    index >= 0 &&
    activePath.slice(index).some((key) => {
      const nodes = elements.get(key)?.();
      return nodes?.anchor?.contains(target) || nodes?.panel?.contains(target);
    })
  );
}
function closeInactive() {
  for (let index = activePath.length - 1; index >= 0; index--) {
    const nodes = elements.get(activePath[index])?.();
    if (
      [nodes?.anchor, nodes?.panel].some(
        (node) =>
          node?.matches(":hover") || node?.contains(document.activeElement),
      )
    ) {
      setActive(activePath.slice(0, index + 1));
      return;
    }
  }
  setActive([]);
}

/** Opens synchronously; the short exit grace lets the pointer cross into the panel. */
export function HoverTooltip({
  children,
  content,
  href,
  className,
  width,
  buttonProps,
  linkProps,
  switchDelay = 0,
  onOpenChange,
  avoidAnchor = false,
  preferLeft = false,
  openOnClick = true,
}: {
  children: ReactNode;
  /** Client renderers can defer expensive formatting until the panel opens. */
  content: ReactNode | (() => ReactNode);
  href?: string;
  switchDelay?: number;
  linkProps?: Pick<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    "aria-label" | "aria-current" | "onClick"
  >;
  className?: string;
  width?: number;
  avoidAnchor?: boolean;
  preferLeft?: boolean;
  openOnClick?: boolean;
  onOpenChange?: (open: boolean) => void;
  buttonProps?: Pick<
    ButtonHTMLAttributes<HTMLButtonElement>,
    | "aria-label"
    | "aria-pressed"
    | "aria-haspopup"
    | "aria-expanded"
    | "onClick"
    | "disabled"
  >;
}) {
  const id = useId();
  const ancestors = useContext(TooltipAncestors);
  const path = useMemo(() => [...ancestors, id], [ancestors, id]);
  const listen = useCallback(
    (listener: () => void) => subscribe(id, listener),
    [id],
  );
  const snapshot = useCallback(() => activePath.includes(id), [id]);
  const open = useSyncExternalStore(listen, snapshot, serverSnapshot);
  const openCallback = useRef(onOpenChange);
  useLayoutEffect(() => {
    openCallback.current = onOpenChange;
  });
  useEffect(() => {
    if (!open) return;
    openCallback.current?.(true);
    return () => openCallback.current?.(false);
  }, [open]);
  const localFragment = href?.startsWith("#");
  const anchor = useRef<HTMLElement | null>(null);
  const [settledHref, setSettledHref] = useState<string>();
  if (settledHref && (!open || settledHref !== href)) setSettledHref(undefined);
  // A slow navigation can leave its anchor mounted beyond the dwell time.
  // Cancel speculation on activation, including focus followed by a touch
  // click. Only the open link needs listeners, even in a very large grid.
  useLayoutEffect(() => {
    const link = anchor.current;
    if (!link || !href || localFragment || !open || settledHref === href)
      return;
    const timer = setTimeout(() => setSettledHref(href), 120);
    const cancel = () => clearTimeout(timer);
    link.addEventListener("pointerdown", cancel);
    link.addEventListener("keydown", cancel);
    link.addEventListener("click", cancel);
    return () => {
      cancel();
      link.removeEventListener("pointerdown", cancel);
      link.removeEventListener("keydown", cancel);
      link.removeEventListener("click", cancel);
    };
  }, [href, localFragment, open, settledHref]);
  const bindAnchor = useCallback((element: HTMLElement | null) => {
    anchor.current = element;
    // Commit-time signal: SSR visibility alone does not mean focus handlers exist.
    if (element) element.dataset.interactiveReady = "true";
  }, []);
  const panel = useRef<HTMLDivElement | null>(null);
  const switching = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelSwitch = () => {
    if (switching.current) clearTimeout(switching.current);
    switching.current = null;
  };
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
  };
  const hide = () => {
    cancelSwitch();
    cancelClose();
    close(id);
  };
  const scheduleClose = () => {
    cancelSwitch();
    cancelClose();
    closing.current = setTimeout(closeInactive, 90);
  };
  const show = (element: HTMLElement, pointer = false) => {
    if (pointer && hoverSuppressed) return;
    cancelClose();
    anchor.current = element;
    // Moving diagonally into the panel can briefly cross an adjacent icon.
    const previous = activePath.at(-1);
    if (
      pointer &&
      switchDelay &&
      previous &&
      previous !== id &&
      elements.get(previous)?.().anchor?.parentElement === element.parentElement
    ) {
      switching.current ??= setTimeout(() => {
        switching.current = null;
        if (!hoverSuppressed && element.matches(":hover")) setActive(path);
      }, switchDelay);
      return;
    }
    cancelSwitch();
    setActive(path);
  };

  useLayoutEffect(() => {
    elements.set(id, () => ({ anchor: anchor.current, panel: panel.current }));
    return () => {
      if (switching.current) clearTimeout(switching.current);
      if (closing.current) clearTimeout(closing.current);
      close(id);
      elements.delete(id);
    };
  }, [id]);

  useLayoutEffect(() => {
    if (!open) return;
    // A highlighted row may contain independent label and value triggers.
    const trigger = anchor.current;
    if (!trigger) return;
    const target = trigger.closest("[data-tooltip-anchor]") ?? trigger;
    let frame = 0;
    const position = () => {
      const popup = panel.current;
      if (!popup) return;
      const rect = target.getBoundingClientRect();
      // Integer offsets can clip the viewport gutter on fractional text widths.
      const { width, height: visibleHeight } = popup.getBoundingClientRect();
      // Clearing max-height to measure a scrolling panel would reset scrollTop.
      const height =
        avoidAnchor && popup.scrollHeight > popup.clientHeight
          ? popup.scrollHeight
          : visibleHeight;
      if (preferLeft && rect.left >= width + 14) {
        if (avoidAnchor) popup.style.maxHeight = "";
        popup.style.left = `${rect.left - width - 6}px`;
        popup.style.top = `${Math.max(8, Math.min(rect.top, window.innerHeight - height - 8))}px`;
        popup.style.visibility = "visible";
        return;
      }
      const left = Math.max(
        8,
        Math.min(rect.right, window.innerWidth - width - 8),
      );
      // A pinned card may grow after its trigger has scrolled out of view.
      const below = Math.max(8, rect.bottom + 6);
      const above = Math.min(window.innerHeight - 8, rect.top - 6);
      const belowSpace = Math.max(0, window.innerHeight - below - 8);
      const aboveSpace = Math.max(0, above - 8);
      const placeBelow =
        height <= belowSpace ||
        (avoidAnchor && height > aboveSpace && belowSpace >= aboveSpace);
      if (avoidAnchor)
        popup.style.maxHeight = `${placeBelow ? belowSpace : aboveSpace}px`;
      const top = placeBelow
        ? below
        : Math.max(
            8,
            above - (avoidAnchor ? Math.min(height, aboveSpace) : height),
          );
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
      popup.style.visibility = "visible";
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && activePath.at(-1) === id) {
        hoverSuppressed = true;
        event.stopImmediatePropagation();
        // A portal can own the keyboard focus. Return it before unmounting the
        // panel; closing afterwards also prevents onFocus from reopening it.
        if (panel.current?.contains(document.activeElement))
          anchor.current?.focus({ preventScroll: true });
        close(id);
      }
    };
    const dismiss = (event: globalThis.PointerEvent) => {
      if (!insideBranch(id, event.target)) close(id);
    };
    const schedulePosition = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          position();
        });
    };
    position();
    // Attribute formulas, images and localized content can arrive after open.
    // Keep the same edge constraints when the card or its anchor changes size.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedulePosition);
    if (panel.current) observer?.observe(panel.current);
    observer?.observe(target);
    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", schedulePosition, {
      capture: true,
      passive: true,
    });
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", dismiss);
      if (closing.current) clearTimeout(closing.current);
    };
  }, [open, id, avoidAnchor, preferLeft]);

  const triggerProps: HTMLAttributes<HTMLElement> = {
    className,
    "aria-describedby": open ? id : undefined,
    onPointerEnter: (event) => {
      if (event.pointerType !== "touch") show(event.currentTarget, true);
    },
    onPointerMove: (event) => {
      if (event.pointerType === "touch") return;
      hoverSuppressed = false;
      if (activePath.at(-1) !== id) show(event.currentTarget, true);
    },
    onPointerLeave: scheduleClose,
    onFocus: (event) => show(event.currentTarget),
    onBlur: (event) => {
      if (!insideBranch(id, event.relatedTarget)) hide();
    },
  };
  return (
    <>
      {localFragment ? (
        <a
          ref={bindAnchor}
          href={href}
          {...triggerProps}
          {...linkProps}
          onClick={(event) => {
            hide();
            linkProps?.onClick?.(event);
          }}
        >
          {children}
        </a>
      ) : href ? (
        <Link
          ref={bindAnchor}
          href={href}
          prefetch={open && settledHref === href}
          {...triggerProps}
          {...linkProps}
        >
          {children}
        </Link>
      ) : (
        <button
          ref={bindAnchor}
          type="button"
          {...buttonProps}
          {...triggerProps}
          onClick={(event) => {
            if (openOnClick) show(event.currentTarget);
            else hide();
            buttonProps?.onClick?.(event);
          }}
        >
          {children}
        </button>
      )}
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="tooltip"
            className="game-hover-tooltip"
            data-infinite-scroll-root=""
            data-tooltip-depth={ancestors.length}
            style={{
              ...(width === undefined
                ? {}
                : { width: `min(${width}px, calc(100vw - 16px))` }),
              zIndex: 100 + ancestors.length,
            }}
            onPointerEnter={cancelClose}
            onPointerLeave={scheduleClose}
            onBlur={(event) => {
              if (!insideBranch(id, event.relatedTarget)) hide();
            }}
          >
            <TooltipAncestors value={path}>
              {typeof content === "function" ? content() : content}
            </TooltipAncestors>
          </div>,
          document.body,
        )}
    </>
  );
}
