import { valveImageProps } from "@/components/valve-asset-image-loader";
import type { ViewportAsset } from "@/domain/viewport-assets";
import { ResourceCache } from "@/lib/resource-cache";
import { browserScope, canPrefetch, catalogQuietAt } from "./resources";

// Reserve first-screen capacity so a long catalog's onLoad events cannot evict
// the other tabs before the user visits them. Combined budget stays 512 / 24 MiB.
const decoded = new ResourceCache<HTMLImageElement>({
  entries: 384,
  bytes: 20 * 1024 * 1024,
  sizeOf: (img) => img.naturalWidth * img.naturalHeight * 4,
});
const encountered = new ResourceCache<HTMLImageElement>({
  entries: 128,
  bytes: 4 * 1024 * 1024,
  sizeOf: (img) => img.naturalWidth * img.naturalHeight * 4,
});
function key(asset: ViewportAsset) {
  return JSON.stringify([
    browserScope(),
    asset.src,
    asset.sizes,
    window.innerWidth,
    window.devicePixelRatio,
  ]);
}
export function isViewportAssetReady(src: string, sizes: string) {
  if (typeof window === "undefined") return false;
  try {
    const assetKey = key({ src, sizes });
    return Boolean(decoded.peek(assetKey) || encountered.peek(assetKey));
  } catch {
    return false;
  }
}
export function rememberViewportAsset(
  asset: ViewportAsset,
  img: HTMLImageElement,
) {
  if (!img.complete || !img.naturalWidth) return;
  try {
    const assetKey = key(asset);
    if (decoded.has(assetKey)) return;
    // Never retain a React-owned DOM node: its fiber can retain the entire old page.
    // A detached Image shares HTTP bytes without keeping component state alive.
    void encountered
      .get(assetKey, () => decodeViewportAsset(asset))
      .catch(() => {});
  } catch {
    // An unverified page can display images without admitting them to the cache.
  }
}
export async function warmViewportAsset(asset: ViewportAsset) {
  const assetKey = key(asset);
  await decoded.get(assetKey, async () => {
    const ready = encountered.peek(assetKey);
    if (ready) {
      encountered.delete(assetKey);
      return ready;
    }
    return decodeViewportAsset(asset);
  });
}
async function decodeViewportAsset(asset: ViewportAsset) {
  const img = new Image();
  const props = asset.unoptimized
    ? { src: asset.src, sizes: "", srcSet: "" }
    : valveImageProps(asset);
  img.fetchPriority = "low";
  img.decoding = "async";
  // Match Next/Image's candidate selection, including DPR; never fetch its oversized fallback first.
  img.sizes = props.sizes ?? "";
  img.srcset = props.srcSet ?? "";
  img.src = props.src;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      img.decode(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Image prefetch timed out")),
          8000,
        );
      }),
    ]);
    // The cache key already includes viewport and DPR. Keep the selected
    // resource, not a responsive listener that outlives cache eviction.
    img.src = img.currentSrc || img.src;
    return img;
  } catch (error) {
    img.removeAttribute("src");
    throw error;
  } finally {
    clearTimeout(timeout);
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
  }
}

/** Pointer, keyboard and scrolling input take precedence over every new
 * speculative batch. A later edit extends the pause, never delaying a click. */
export function viewportTurns(signal: AbortSignal, afterReadMs = 0) {
  // A new locale or release mounts a new queue, often between two clicks.
  let lastInput = performance.now();
  const input = () => {
    lastInput = performance.now();
  };
  for (const event of ["pointerdown", "keydown", "input", "wheel", "touchmove"])
    window.addEventListener(event, input, {
      capture: true,
      passive: true,
      signal,
    });
  let lastStart = -Infinity;
  return async (quietMs = 100, spacing = 0) => {
    // Keep a slow or continuously scrolling list from starving the offline
    // copy. New input still extends the pause independently of this upper bound.
    const deadline = performance.now() + 1500;
    const allowed = await backgroundTurn(signal, () =>
      Math.max(
        lastInput + quietMs,
        lastStart + spacing,
        afterReadMs ? Math.min(deadline, catalogQuietAt(afterReadMs)) : 0,
      ),
    );
    if (allowed) lastStart = performance.now();
    return allowed;
  };
}

/** Yield between small batches; cancel queued work on release/locale changes. */
export function backgroundTurn(
  signal: AbortSignal,
  resumeAt?: () => number,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
      const allowed = !signal.aborted && canPrefetch();
      const pause = resumeAt && allowed ? resumeAt() - performance.now() : 0;
      if (pause > 0) {
        timer = setTimeout(finish, Math.ceil(pause));
        return;
      }
      signal.removeEventListener("abort", finish);
      resolve(allowed);
    };
    signal.addEventListener("abort", finish, { once: true });
    if (window.requestIdleCallback)
      idle = window.requestIdleCallback(finish, { timeout: 1500 });
    else timer = setTimeout(finish, 100);
  });
}

// Native lazy loading can enqueue hundreds of images beyond the viewport.
// With HTTP/1.1 this leaves a new page's small script waiting for the whole
// grid. Start at most four new thumbnails and drop scrolled-away work.
const waiting = new Map<Element, () => Promise<void>>();
const visible = new Set<Element>();
let loading = 0;
let observer: IntersectionObserver | undefined;
let resume: ReturnType<typeof setTimeout> | undefined;
function prioritizeLink(event: MouseEvent) {
  if (
    !waiting.size ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element) ||
    !event.target.closest("a[href]")
  )
    return;
  // A click (including keyboard activation) can arrive before the destination
  // is mounted. Stop refilling old slots while the router gets its response.
  // Unmount releases the queue sooner. A cancelled navigation resumes here.
  clearTimeout(resume);
  resume = setTimeout(() => {
    resume = undefined;
    fillImageSlots();
  }, 200);
}
function fillImageSlots() {
  if (resume !== undefined) return;
  while (loading < 4 && visible.size) {
    const target = visible.values().next().value!;
    visible.delete(target);
    const load = waiting.get(target);
    if (!load) continue;
    observer?.unobserve(target);
    waiting.delete(target);
    loading++;
    void load().finally(() => {
      loading--;
      fillImageSlots();
    });
  }
}

export function requestThumbnail(
  target: Element,
  asset: ViewportAsset,
  show: () => void,
) {
  if (!observer) document.addEventListener("click", prioritizeLink, true);
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && waiting.has(entry.target))
          visible.add(entry.target);
        else visible.delete(entry.target);
      }
      fillImageSlots();
    },
    { rootMargin: "120px 0px" },
  );
  let cancelled = false;
  waiting.set(target, async () => {
    try {
      const cacheKey = key(asset);
      if (!decoded.has(cacheKey)) {
        await encountered.get(cacheKey, () => decodeViewportAsset(asset));
      }
    } catch {
      // Render the regular image with its existing error / fallback handling.
    }
    if (!cancelled) show();
  });
  observer.observe(target);
  return () => {
    cancelled = true;
    waiting.delete(target);
    visible.delete(target);
    observer?.unobserve(target);
    if (!waiting.size) {
      document.removeEventListener("click", prioritizeLink, true);
      clearTimeout(resume);
      resume = undefined;
      observer?.disconnect();
      observer = undefined;
    }
  };
}
