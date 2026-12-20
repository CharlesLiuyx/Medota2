"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useLocale } from "@/i18n/provider";
import { withLocale } from "@/i18n/locale";
import { withRelease } from "@/domain/releases";
import { useRelease } from "./release-navigation";
import {
  VIEWPORT_CATALOGS,
  viewportAssetLimit,
  type ViewportManifest,
  type ViewportCatalog,
} from "@/domain/viewport-assets";
import { viewportTurns, warmViewportAsset } from "@/browser/viewport-assets";
import { loadMapRaster } from "./map/raster-cache";
import { HEIGHT_PALETTE_KEY } from "@/domain/map/height-palette";
import {
  canPrefetch,
  resourceKey,
  loadBrowserResource,
  verifyResourceResponse,
} from "@/browser/resources";

export function useTabIntent(mapOverviewUrl?: string) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  useEffect(() => cancel, [cancel, router]);
  const prepare = ({
    currentTarget,
    type,
    pointerType,
  }: {
    currentTarget: HTMLAnchorElement;
    type: string;
    pointerType?: string;
  }) => {
    // Touch enters immediately before click. Pointer focus also follows an
    // earlier enter. In both cases the actual navigation takes precedence.
    if (
      pointerType === "touch" ||
      (type === "focus" && !currentTarget.matches(":focus-visible"))
    )
      return;
    cancel();
    // A full prefetch and an immediate click can issue two concurrent dynamic
    // page requests. Only speculate if the pointer or keyboard focus settles.
    const href = currentTarget.href;
    timer.current = setTimeout(() => {
      if (
        currentTarget.isConnected &&
        currentTarget.href === href &&
        canPrefetch()
      )
        router.prefetch(currentTarget.pathname + currentTarget.search, {
          kind: PrefetchKind.FULL,
        });
    }, 65);
  };
  return {
    onPointerEnter: prepare,
    onPointerLeave: cancel,
    onPointerDown: cancel,
    onFocus: prepare,
    onKeyDown: cancel,
    onBlur: cancel,
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      cancel();
      if (
        mapOverviewUrl &&
        event.currentTarget.pathname === "/map" &&
        event.button === 0 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      ) {
        // Let the router claim a connection first. Otherwise the code and
        // bitmap can fill the remaining slots behind a grid of thumbnails.
        timer.current = setTimeout(() => {
          timer.current = undefined;
          void Promise.allSettled([
            import("./map/map-viewer"),
            loadMapRaster(mapOverviewUrl),
          ]);
        }, 0);
      }
    },
  };
}

export function TabPreload({ hasMap }: { hasMap?: boolean }) {
  const release = useRelease();
  const locale = useLocale();
  const router = useRouter();
  useEffect(() => {
    if (!release) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Let the displayed list finish its cursor requests and start its own
    // replica before asking the server to materialize other catalogs.
    const nextTurn = viewportTurns(signal, 150);
    let running = false;
    const href = (path: string) =>
      withLocale(withRelease(path, release), locale);
    async function warmViewport(entity: ViewportCatalog | "map") {
      if (!(await nextTurn(320, 240))) return;
      const limit =
        entity === "map"
          ? 32
          : viewportAssetLimit(entity, window.innerWidth, window.innerHeight);
      const url = new URL(
        href("/api/catalog/viewport"),
        window.location.origin,
      );
      // withLocale/withRelease deliberately leave API links alone.
      url.searchParams.set("release", release!);
      url.searchParams.set("lang", locale);
      url.searchParams.set("entity", entity);
      url.searchParams.set("limit", String(limit));
      try {
        const { assets, rasters } = await loadBrowserResource<ViewportManifest>(
          resourceKey(["viewport-assets", url.search]),
          async () => {
            const response = await fetch(url, {
              priority: "low",
              signal: AbortSignal.timeout(15000),
            });
            verifyResourceResponse(response);
            if (!response.ok) throw new Error("Viewport prefetch unavailable");
            return response.json();
          },
          "background",
          300_000,
        );
        for (const raster of rasters ?? []) {
          if (!(await nextTurn())) return;
          void loadMapRaster(
            raster.url,
            raster.heightPalette ? HEIGHT_PALETTE_KEY : undefined,
            "low",
          ).catch(() => {});
        }
        for (let offset = 0; offset < assets.length; offset += 4) {
          if (!(await nextTurn())) return;
          await Promise.allSettled(
            assets.slice(offset, offset + 4).map(warmViewportAsset),
          );
        }
        if (!signal.aborted) {
          const mark = `medota2:viewport:${entity}:${release}:${locale}`;
          performance.clearMarks(mark);
          performance.mark(mark);
        }
      } catch {
        /* Speculative failures leave normal navigation available; resume can retry. */
      }
    }
    async function run() {
      if (running || !canPrefetch() || signal.aborted) return;
      running = true;
      try {
        // Load the shared detail controls before long lists of thumbnails can
        // occupy every connection. No hidden trees or per-entity requests.
        if (!(await nextTurn())) return;
        void Promise.allSettled([
          location.pathname === "/heroes"
            ? import("./hero-detail-controls")
            : import("./owner-attribute-list"),
          import("./unit-stats"),
          import("./item-summary"),
        ]);
        // The first map visit may need to generate the fitted texture.
        // Let it start in a quiet frame, even during a run of short visits.
        if (hasMap && location.pathname !== "/map") await warmViewport("map");
        // A dynamic prefetch returns before the server finishes. Starting
        // several of them together can occupy every reader when a click
        // arrives. Space them out and leave the two large, unrelated
        // projections (attributes and comparisons) to explicit tab intent.
        // Next disables route prefetch in dev. Image warming still runs.
        if (process.env.NODE_ENV === "production") {
          for (const path of [
            ...VIEWPORT_CATALOGS.map((entity) => `/${entity}`),
            ...(hasMap ? ["/map"] : []),
          ]) {
            if (location.pathname === path) continue;
            if (!(await nextTurn(400, 340))) return;
            if (location.pathname !== path)
              router.prefetch(href(path), { kind: PrefetchKind.FULL });
          }
        }
        for (const entity of VIEWPORT_CATALOGS) await warmViewport(entity);
      } finally {
        running = false;
      }
    }
    // Hydration has finished. Let the current page and its eager resources settle first.
    const start = () => {
      void run();
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    document.addEventListener("visibilitychange", start);
    window.addEventListener("online", start);
    window.addEventListener("resize", start);
    return () => {
      controller.abort();
      window.removeEventListener("load", start);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("online", start);
      window.removeEventListener("resize", start);
    };
  }, [release, locale, router, hasMap]);
  return null;
}
