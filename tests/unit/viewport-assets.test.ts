// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useTabIntent } from "@/components/tab-preload";
import * as rasters from "@/components/map/raster-cache";
import { firstSkillImages, viewportAssetLimit } from "@/domain/viewport-assets";
import { valveImageProps } from "@/components/valve-asset-image-loader";
import { prepareBrowserReplica } from "@/browser/catalog-replica";
import { trackCatalogRead } from "@/browser/resources";
import {
  backgroundTurn,
  viewportTurns,
  isViewportAssetReady,
  rememberViewportAsset,
  requestThumbnail,
  warmViewportAsset,
} from "@/browser/viewport-assets";

const asset = { src: "/valve-assets/hero/axe?v=version-a", sizes: "96px" };
const router = vi.hoisted(() => ({ prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
beforeEach(() => {
  Object.assign(document.documentElement.dataset, {
    environmentVerification: "verified",
    environment: "test",
    dataClass: "synthetic-fixture",
    environmentRun: crypto.randomUUID(),
    environmentFingerprint: "test",
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("viewport image warming", () => {
  it("hints only the first displayed skills with the same versioned DPR candidates as the cards", () => {
    const skills = ["one", "two", "three", "later"].map((internal_name) => ({
      internal_name,
    }));
    const images = firstSkillImages(skills, "checked/a");
    expect(images).toEqual(
      ["one", "two", "three"].map((name) => ({
        src: `/valve-assets/ability/${name}?v=checked%2Fa`,
        sizes: "56px",
      })),
    );
    expect(firstSkillImages([], "other")).toEqual([]);
    const { srcSet, sizes } = valveImageProps(images[0]);
    expect(sizes).toBe("56px");
    for (const width of [64, 128]) {
      expect(srcSet).toContain(`${images[0].src}&width=${width} ${width}w`);
    }
  });
  it("gives the map navigation a connection before fetching its texture", () => {
    vi.useFakeTimers();
    const anchor = document.createElement("a");
    anchor.href = "/map?release=a";
    const image = vi.spyOn(rasters, "loadMapRaster").mockResolvedValue({
      image: new Image(),
      width: 1,
      height: 1,
      changed: 0,
    });
    const { result, unmount } = renderHook(() =>
      useTabIntent("/map/assets/overview.webp?v=a"),
    );
    const click = (metaKey = false) =>
      result.current.onClick({
        currentTarget: anchor,
        button: 0,
        metaKey,
      } as React.MouseEvent<HTMLAnchorElement>);
    try {
      click(true);
      vi.advanceTimersByTime(1);
      expect(image).not.toHaveBeenCalled();
      click();
      expect(image).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(image).toHaveBeenCalledWith("/map/assets/overview.webp?v=a");
      click();
      unmount();
      vi.advanceTimersByTime(1);
      expect(image).toHaveBeenCalledTimes(1);
    } finally {
      image.mockRestore();
    }
  });
  it("leaves immediate navigation to the click and only prefetches settled, current tabs", () => {
    vi.useFakeTimers();
    const anchor = document.createElement("a");
    anchor.href = "/map?release=a";
    document.body.append(anchor);
    const { result, unmount } = renderHook(useTabIntent);
    const enter = (pointerType = "mouse") =>
      result.current.onPointerEnter({
        currentTarget: anchor,
        type: "pointerenter",
        pointerType,
      });
    try {
      for (const cancel of [
        result.current.onPointerDown,
        result.current.onPointerLeave,
        result.current.onKeyDown,
        result.current.onBlur,
      ]) {
        enter();
        vi.advanceTimersByTime(32);
        cancel();
        vi.advanceTimersByTime(100);
      }
      enter("touch");
      vi.advanceTimersByTime(100);
      enter();
      anchor.href = "/map?release=b";
      vi.advanceTimersByTime(100);
      expect(router.prefetch).not.toHaveBeenCalled();
      enter();
      vi.advanceTimersByTime(100);
      expect(router.prefetch).toHaveBeenCalledWith("/map?release=b", {
        kind: "full",
      });
      enter();
    } finally {
      unmount();
      anchor.remove();
    }
    vi.advanceTimersByTime(100);
    expect(router.prefetch).toHaveBeenCalledTimes(1);
  });
  it.each(["heroes", "abilities"] as const)(
    "skips a cold %s replica on a short visit",
    async (entity) => {
      vi.useFakeTimers();
      const load = vi.fn();
      vi.stubGlobal("fetch", load);
      const controller = new AbortController();
      const pending = prepareBrowserReplica(
        {
          entity,
          locale: "zh-CN",
          datasetVersionId: "test",
          assetDatasetVersionId: "icons",
        },
        controller.signal,
      );
      await vi.advanceTimersByTimeAsync(120);
      expect(load).not.toHaveBeenCalled();
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      await vi.advanceTimersByTimeAsync(500);
      expect(load).not.toHaveBeenCalled();
    },
  );
  it("bounds visible thumbnails and drops queued, scrolled-away and unmounted work", async () => {
    let notify!: (
      entries: Pick<IntersectionObserverEntry, "target" | "isIntersecting">[],
    ) => void;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const finish: (() => void)[] = [];
    vi.stubGlobal("Image", function Image() {
      const img = document.createElement("img");
      img.decode = () => new Promise<void>((resolve) => finish.push(resolve));
      return img;
    });
    const shown: number[] = [];
    const entries = Array.from({ length: 7 }, () => ({
      target: document.createElement("span"),
      isIntersecting: true,
    }));
    const cancel = entries.map(({ target }, i) =>
      requestThumbnail(target, { ...asset, src: asset.src + i }, () =>
        shown.push(i),
      ),
    );
    notify(entries);
    await vi.waitFor(() => expect(finish).toHaveLength(4));
    cancel[0]();
    cancel[4]();
    notify([{ ...entries[5], isIntersecting: false }]);
    vi.useFakeTimers();
    const link = document.createElement("a");
    link.href = "/heroes/axe";
    link.onclick = (event) => event.preventDefault();
    document.body.append(link);
    link.click();
    link.remove();
    finish[0]();
    await vi.advanceTimersByTimeAsync(199);
    expect(finish).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1);
    vi.useRealTimers();
    await vi.waitFor(() => expect(finish).toHaveLength(5));
    finish.slice(1).forEach((done) => done());
    await vi.waitFor(() => expect(shown).toEqual([1, 2, 3, 6]));
    notify([entries[5]]);
    await vi.waitFor(() => expect(finish).toHaveLength(6));
    finish[5]();
    await vi.waitFor(() => expect(shown.at(-1)).toBe(5));
    cancel.forEach((stop) => stop());
  });
  it("uses a map marker's exact URL without selecting a new width", async () => {
    const marker = document.createElement("img");
    marker.decode = async () => {};
    vi.stubGlobal("Image", function Image() {
      return marker;
    });
    const src = "/map/icons/ancient?v=revision";
    await warmViewportAsset({ src, sizes: "native", unoptimized: true });
    expect(marker.src).toBe(new URL(src, location.origin).href);
    expect(marker.hasAttribute("srcset")).toBe(false);
  });

  it("lets a second selection cancel a newly mounted queue before it starts", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const run = vi.fn();
    const pending = viewportTurns(controller.signal)(300).then(run);
    await vi.advanceTimersByTimeAsync(200);
    expect(run).not.toHaveBeenCalled();
    controller.abort();
    await pending;
    expect(run).toHaveBeenCalledWith(false);
  });
  it("keeps warmed tabs ready when long catalogs load more than the image budget", async () => {
    vi.stubGlobal("Image", function Image() {
      const img = document.createElement("img");
      Object.defineProperties(img, {
        naturalWidth: { value: 96 },
        naturalHeight: { value: 54 },
      });
      img.decode = async () => {};
      return img;
    });
    await warmViewportAsset(asset);
    const loaded = new Image();
    let last = asset;
    for (let index = 0; index < 600; index++) {
      last = {
        src: `/valve-assets/ability/loaded-${index}?v=a`,
        sizes: "56px",
      };
      rememberViewportAsset(last, loaded);
    }
    await vi.waitFor(() =>
      expect(isViewportAssetReady(last.src, last.sizes)).toBe(true),
    );
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(true);
    expect(
      isViewportAssetReady("/valve-assets/ability/loaded-0?v=a", "56px"),
    ).toBe(false);
  });
  it("shares concurrent decoding, matches responsive candidates and isolates version, size and environment", async () => {
    const instances: HTMLImageElement[] = [];
    let resolve!: () => void;
    const decode = vi.fn(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        }),
    );
    vi.stubGlobal("Image", function Image() {
      const img = document.createElement("img");
      Object.defineProperties(img, {
        naturalWidth: { value: 192 },
        naturalHeight: { value: 108 },
        currentSrc: { value: "http://localhost/selected-192.png" },
      });
      img.decode = decode;
      instances.push(img);
      return img;
    });
    const first = warmViewportAsset(asset),
      second = warmViewportAsset(asset);
    await Promise.resolve();
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(false);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(instances[0].srcset).toContain("width=96 96w");
    expect(instances[0].sizes).toBe("96px");
    resolve();
    await Promise.all([first, second]);
    expect(instances[0].src).toBe("http://localhost/selected-192.png");
    expect(instances[0].hasAttribute("srcset")).toBe(false);
    expect(instances[0].hasAttribute("sizes")).toBe(false);
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(true);
    expect(
      isViewportAssetReady(
        asset.src.replace("version-a", "version-b"),
        asset.sizes,
      ),
    ).toBe(false);
    expect(isViewportAssetReady(asset.src, "36px")).toBe(false);
    document.documentElement.dataset.environmentRun = "other";
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(false);
  });
  it("does not cache failed images and retries", async () => {
    const decode = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined);
    const instances: HTMLImageElement[] = [];
    vi.stubGlobal("Image", function Image() {
      const img = document.createElement("img");
      Object.defineProperties(img, {
        naturalWidth: { value: 96 },
        naturalHeight: { value: 54 },
      });
      img.decode = decode;
      instances.push(img);
      return img;
    });
    await expect(warmViewportAsset(asset)).rejects.toThrow("offline");
    for (const name of ["src", "srcset", "sizes"])
      expect(instances[0].hasAttribute(name)).toBe(false);
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(false);
    await warmViewportAsset(asset);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(isViewportAssetReady(asset.src, asset.sizes)).toBe(true);
  });
  it("lets a burst of input finish before the next batch and cancels a paused batch", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const turn = viewportTurns(controller.signal);
    const ran = vi.fn();
    window.dispatchEvent(new Event("pointerdown"));
    const pending = turn(250).then(ran);
    await vi.advanceTimersByTimeAsync(190);
    window.dispatchEvent(new Event("keydown"));
    await vi.advanceTimersByTimeAsync(150);
    expect(ran).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(110);
    await pending;
    expect(ran).toHaveBeenCalledWith(true);
    window.dispatchEvent(new Event("wheel"));
    const late = turn(250);
    await vi.advanceTimersByTimeAsync(130);
    controller.abort();
    await expect(late).resolves.toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("defers speculative work across cursor reads, including failed requests, without holding input", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let finish!: () => void;
    const reading = trackCatalogRead(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const ran = vi.fn();
    const waiting = viewportTurns(controller.signal, 60)(100).then(ran);
    await vi.advanceTimersByTimeAsync(200);
    expect(ran).not.toHaveBeenCalled();
    await expect(trackCatalogRead(Promise.resolve("visible"))).resolves.toBe(
      "visible",
    );
    finish();
    await reading;
    await vi.advanceTimersByTimeAsync(45);
    await expect(
      trackCatalogRead(Promise.reject(new Error("offline"))),
    ).rejects.toThrow("offline");
    await vi.advanceTimersByTimeAsync(59);
    expect(ran).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await waiting;
    expect(ran).toHaveBeenCalledWith(true);
    controller.abort();
  });
  it("bounds the wait for pagination even if a response stalls", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let finish!: () => void;
    const reading = trackCatalogRead(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const ran = vi.fn();
    const waiting = viewportTurns(controller.signal, 150)(400).then(ran);
    await vi.advanceTimersByTimeAsync(1499);
    expect(ran).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await waiting;
    expect(ran).toHaveBeenCalledWith(true);
    finish();
    await reading;
    controller.abort();
  });
  it("waits for quiet input and separates expensive background requests", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const turn = viewportTurns(controller.signal);
    const ran = vi.fn();
    const first = turn(900).then(ran);
    await vi.advanceTimersByTimeAsync(180);
    window.dispatchEvent(new Event("pointerdown"));
    await vi.advanceTimersByTimeAsync(700);
    expect(ran).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await first;
    expect(ran).toHaveBeenCalledWith(true);
    const second = turn(900, 1000).then(ran);
    await vi.advanceTimersByTimeAsync(999);
    expect(ran).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(ran).toHaveBeenCalledTimes(2);
    controller.abort();
  });
  it("cancels idle work and skips data saver", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const pending = backgroundTurn(controller.signal);
    controller.abort();
    await expect(pending).resolves.toBe(false);
    vi.stubGlobal("navigator", {
      onLine: true,
      connection: { saveData: true },
    });
    const skipped = backgroundTurn(new AbortController().signal);
    await vi.runAllTimersAsync();
    await expect(skipped).resolves.toBe(false);
  });
  it("sizes work to the viewport and bounds very large screens", () => {
    expect(viewportAssetLimit("units", 390, 844)).toBe(22);
    expect(viewportAssetLimit("units", 1440, 900)).toBe(72);
    expect(viewportAssetLimit("heroes", 1440, 500)).toBe(120);
    expect(viewportAssetLimit("heroes", 10000, 10000)).toBe(192);
  });
});
