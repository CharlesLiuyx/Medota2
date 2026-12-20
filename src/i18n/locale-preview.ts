"use client";

import { createContext, useContext, useEffect, type RefObject } from "react";
import type { useRouter } from "next/navigation";
import { withLocale, type Locale } from "./locale";

export const LocalePreview = createContext<RefObject<Locale | null> | null>(
  null,
);

function blankSpace(event: PointerEvent) {
  const target = event.target;
  if (
    !(target instanceof HTMLElement) ||
    target.isContentEditable ||
    target.closest(
      'a, button, input, textarea, select, label, summary, img, video, audio, canvas, iframe, [draggable=true], [tabindex]:not([tabindex="-1"]), [role=button], [role=link], [role=slider], [role=option], [role=dialog], [role=tooltip]',
    )
  )
    return false;
  // A paragraph can be much wider than its last line. Hit-test actual text.
  for (const node of target.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
      )
        return false;
    }
  }
  return true;
}

const currentPage = () => location.pathname + location.search + location.hash;

/** Keep the press alive across both server-rendered locale transitions. */
export function useLocalePreview(router: ReturnType<typeof useRouter>) {
  const preview = useContext(LocalePreview);
  useEffect(() => {
    if (!preview) return;
    let cancel: (() => void) | undefined;
    const down = (event: PointerEvent) => {
      cancel?.();
      if (
        event.pointerType !== "mouse" ||
        event.buttons !== 1 ||
        event.button !== 0 ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !blankSpace(event)
      )
        return;
      const lang = document.documentElement.lang;
      if (lang !== "en" && lang !== "zh-CN") return;
      const next = lang === "en" ? "zh-CN" : "en";
      const original = currentPage();
      const alternate = withLocale(original, next, true);
      const press = new AbortController();
      const options = { capture: true, signal: press.signal };
      const finish = () => {
        clearTimeout(timer);
        press.abort();
        cancel = undefined;
        if (preview.current === null) return;
        preview.current = null;
        // Also supersede an in-flight preview if release beats the response.
        if (currentPage() === alternate || currentPage() === original)
          router.replace(original, { scroll: false });
      };
      const timer = setTimeout(() => {
        if (
          currentPage() !== original ||
          window.getSelection()?.isCollapsed === false
        )
          return finish();
        preview.current = next;
        router.replace(alternate, { scroll: false });
      }, 1700);
      cancel = finish;
      window.addEventListener(
        "pointermove",
        (e) => {
          if (
            e.pointerId === event.pointerId &&
            (!(e.buttons & 1) ||
              (!preview.current &&
                Math.hypot(
                  e.clientX - event.clientX,
                  e.clientY - event.clientY,
                ) > 6))
          )
            finish();
        },
        options,
      );
      window.addEventListener("pointerup", finish, options);
      window.addEventListener("pointercancel", finish, options);
      window.addEventListener("dragstart", finish, options);
      window.addEventListener("blur", finish, { signal: press.signal });
      window.addEventListener("pagehide", finish, options);
      window.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Escape") finish();
        },
        options,
      );
      document.addEventListener("visibilitychange", finish, options);
    };
    window.addEventListener("pointerdown", down);
    return () => {
      window.removeEventListener("pointerdown", down);
      cancel?.();
    };
  }, [preview, router]);
}
