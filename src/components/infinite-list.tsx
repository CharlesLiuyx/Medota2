"use client";
import { useTranslations } from "@/i18n/provider";
import type { Translator } from "@/i18n/messages";
import { trackCatalogRead } from "@/browser/resources";

import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  INFINITE_LIST_LOCAL_CHUNK_SIZE,
  infiniteListPrefetchMargins,
  infiniteListPrefetchRootMargin,
  type InfiniteListProblem,
  type ListLoadDirection,
  type ListSlice,
} from "@/domain/infinite-list";

type StableKey = string | number;

export interface RemoteCursorListSource<T> {
  kind: "remote";
  endpoint: string;
  initialSlice: ListSlice<T>;
  identity?: string;
  /** A full copy is filling the same window. Keep online reads near the viewport. */
  preferReplica?: boolean;
}

export interface LocalArrayListSource<T> {
  kind: "local";
  items: readonly T[];
  chunkSize?: number;
  initialChunkIndex?: number;
  identity?: string;
  /** Same query and order, with new cell values or a longer local result. */
  windowIdentity?: string;
}

export type InfiniteListSource<T> =
  RemoteCursorListSource<T> | LocalArrayListSource<T>;

export interface InfiniteListMessages {
  loadingBefore: string;
  loadingAfter: string;
  loadFailed: string;
  retryBefore: string;
  retryAfter: string;
  complete: string;
  loaded: (shown: number, total?: number) => string;
}

export interface InfiniteChunkRenderContext<T> {
  chunkId: string;
  chunkIndex: number;
  isFirstChunk: boolean;
  isLastChunk: boolean;
  previousItem: T | undefined;
  nextItem: T | undefined;
}

export interface InfiniteListChunk<T> {
  id: string;
  items: T[];
  rendered: boolean;
  measuredHeight: number | null;
}

export interface InfiniteListDirectionStatus {
  loading: boolean;
  error: string | null;
}

interface InfiniteListState<T> {
  identity: string;
  windowIdentity?: string;
  generation: number;
  chunks: InfiniteListChunk<T>[];
  previousCursor: string | null;
  nextCursor: string | null;
  total: number | undefined;
  before: InfiniteListDirectionStatus;
  after: InfiniteListDirectionStatus;
  liveMessage: string;
  revision: number;
}

interface ScrollAnchor {
  chunkId: string;
  top: number;
  scrollTop: number;
}

interface InFlightRequest {
  controller: AbortController;
  cursor: string;
  generation: number;
}

export interface UseInfiniteListOptions<T> {
  source: InfiniteListSource<T>;
  paused?: boolean;
  getKey: (item: T) => StableKey;
  messages?: Partial<InfiniteListMessages>;
  onStale?: (problem: InfiniteListStaleProblem) => void;
}

export type InfiniteListStaleProblem = Pick<
  InfiniteListProblem,
  "code" | "message"
> & {
  code: "invalid_cursor" | "stream_mismatch" | "dataset_unavailable";
};

export interface UseInfiniteListResult<T> {
  chunks: readonly InfiniteListChunk<T>[];
  total: number | undefined;
  shownCount: number;
  isEmpty: boolean;
  isBusy: boolean;
  hasReachedStart: boolean;
  hasReachedEnd: boolean;
  before: InfiniteListDirectionStatus;
  after: InfiniteListDirectionStatus;
  liveMessage: string;
  rootRef: (node: HTMLElement | null) => void;
  topSentinelRef: (node: HTMLElement | null) => void;
  bottomSentinelRef: (node: HTMLElement | null) => void;
  chunkRef: (chunkId: string, node: HTMLElement | null) => void;
  /** A local block can also fill its offscreen rows over several frames. */
  pauseOffscreenAppend: () => boolean;
  retryBefore: () => void;
  retryAfter: () => void;
}

export interface InfiniteListProps<T> extends UseInfiniteListOptions<T> {
  renderChunk: (
    items: readonly T[],
    context: InfiniteChunkRenderContext<T>,
  ) => ReactNode;
  emptyFallback?: ReactNode;
  className?: string;
  chunkClassName?: string;
  ariaLabel?: string;
  contentRole?: "list" | "group";
  showComplete?: boolean;
}

function defaultMessages(t: Translator): InfiniteListMessages {
  return {
    loadingBefore: t("正在加载更早的结果…"),
    loadingAfter: t("正在加载更多结果…"),
    loadFailed: t("加载失败。"),
    retryBefore: t("重试较早结果"),
    retryAfter: t("重试更多结果"),
    complete: t("已显示全部结果。"),
    loaded: (shown, total) =>
      total === undefined
        ? t("已显示 {shown} 项结果。", { shown })
        : t("已显示 {shown} / {total} 项。", { shown, total }),
  };
}

const IDLE_DIRECTION: InfiniteListDirectionStatus = {
  loading: false,
  error: null,
};

export function useInfiniteList<T>({
  source,
  paused = false,
  getKey,
  messages: messageOverrides,
  onStale,
}: UseInfiniteListOptions<T>): UseInfiniteListResult<T> {
  const t = useTranslations();
  const messages = useMemo(
    () => ({ ...defaultMessages(t), ...messageOverrides }),
    [messageOverrides, t],
  );
  const sourceRef = useRef(source);
  const getKeyRef = useRef(getKey);
  const messagesRef = useRef(messages);
  const onStaleRef = useRef(onStale);
  useLayoutEffect(() => {
    sourceRef.current = source;
    getKeyRef.current = getKey;
    messagesRef.current = messages;
    onStaleRef.current = onStale;
  }, [getKey, messages, onStale, source]);

  const generationRef = useRef(0);
  const editing = useRef(false);
  const deferredAppend = useRef(false);
  const staleResetStartedRef = useRef(false);
  const sequenceRef = useRef(0);
  const sourceIdentity = getSourceIdentity(source, getKey);
  const identityRef = useRef(sourceIdentity);
  const consumedRef = useRef({
    before: new Set<string>(),
    after: new Set<string>(),
  });
  const inFlightRef = useRef<{
    before: InFlightRequest | null;
    after: InFlightRequest | null;
  }>({ before: null, after: null });
  const rootElementRef = useRef<HTMLElement | null>(null);
  const scrollRootRef = useRef<HTMLElement | null>(null);
  const topSentinelElementRef = useRef<HTMLElement | null>(null);
  const bottomSentinelElementRef = useRef<HTMLElement | null>(null);
  const pauseOffscreenAppend = useCallback(
    () =>
      editing.current &&
      (bottomSentinelElementRef.current?.getBoundingClientRect().top ?? 0) >=
        listViewport(scrollRootRef.current).bottom,
    [],
  );
  const chunkElementsRef = useRef(new Map<string, HTMLElement>());
  const intersectionObserverRef = useRef<IntersectionObserver | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const fallbackFrameRef = useRef<number | null>(null);
  const boundaryIntersectingRef = useRef({ before: false, after: false });
  const pendingAnchorRef = useRef<ScrollAnchor | null>(null);

  const makeChunk = useCallback((items: T[]): InfiniteListChunk<T> => {
    sequenceRef.current += 1;
    return {
      id: `infinite-chunk-${generationRef.current}-${sequenceRef.current}`,
      items,
      rendered: true,
      measuredHeight: null,
    };
  }, []);

  const [currentState, setState] = useState<InfiniteListState<T>>(() =>
    createInitialState(source, sourceIdentity, 0, getKey),
  );
  // A new filter must never render old chunks with the new columns. Switch
  // the render snapshot now, leaving observer/request cleanup to commit.
  const state =
    currentState.identity === sourceIdentity
      ? currentState
      : createInitialState(
          source,
          sourceIdentity,
          currentState.generation + 1,
          getKey,
          currentState,
        );
  if (state !== currentState) setState(state);
  const stateRef = useRef(state);

  const commit = useCallback(
    (update: (current: InfiniteListState<T>) => InfiniteListState<T>) => {
      const current = stateRef.current;
      const next = update(current);
      if (next === current) return;
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  const abortRequests = useCallback(() => {
    inFlightRef.current.before?.controller.abort();
    inFlightRef.current.after?.controller.abort();
    inFlightRef.current = { before: null, after: null };
  }, []);

  useLayoutEffect(() => {
    if (identityRef.current === sourceIdentity) return;

    abortRequests();
    generationRef.current += 1;
    identityRef.current = sourceIdentity;
    consumedRef.current = { before: new Set(), after: new Set() };
    staleResetStartedRef.current = false;
    boundaryIntersectingRef.current = { before: false, after: false };
    pendingAnchorRef.current = null;
    stateRef.current = state;
  }, [abortRequests, sourceIdentity, state]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      abortRequests();
      if (fallbackFrameRef.current !== null) {
        window.cancelAnimationFrame(fallbackFrameRef.current);
      }
    },
    [abortRequests],
  );

  const captureAnchor = useCallback((): ScrollAnchor | null => {
    const root = rootElementRef.current;
    if (!root) return null;
    const scrollRoot = scrollRootRef.current;
    const viewport = listViewport(scrollRoot);
    const elements = root.querySelectorAll<HTMLElement>(
      "[data-infinite-chunk-id]",
    );
    // A second table below the fold moves when the first table grows. It
    // cannot anchor the viewport to a row the reader has never seen.
    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      if (rect.bottom > viewport.top && rect.top < viewport.bottom) {
        return {
          chunkId: element.dataset.infiniteChunkId ?? "",
          top: rect.top - viewport.top,
          scrollTop: scrollRoot?.scrollTop ?? window.scrollY,
        };
      }
    }
    return null;
  }, []);

  const restoreAnchor = useCallback(() => {
    const anchor = pendingAnchorRef.current;
    pendingAnchorRef.current = null;
    if (!anchor || !rootElementRef.current) return;
    const scrollRoot = scrollRootRef.current;
    // A transition may commit after a subsequent scroll or native anchoring.
    if ((scrollRoot?.scrollTop ?? window.scrollY) !== anchor.scrollTop) return;

    const elements = rootElementRef.current.querySelectorAll<HTMLElement>(
      "[data-infinite-chunk-id]",
    );
    const element = Array.from(elements).find(
      (candidate) => candidate.dataset.infiniteChunkId === anchor.chunkId,
    );
    if (!element) return;
    const delta =
      element.getBoundingClientRect().top -
      listViewport(scrollRoot).top -
      anchor.top;
    if (Math.abs(delta) > 0.5) (scrollRoot ?? window).scrollBy(0, delta);
  }, []);

  const loadDirectionRef = useRef<(direction: ListLoadDirection) => void>(
    () => {
      // Assigned below; the indirection keeps observers stable across source resets.
    },
  );

  const loadDirection = useCallback(
    async (direction: ListLoadDirection) => {
      if (paused || inFlightRef.current[direction]) return;
      const current = stateRef.current;
      const cursor =
        direction === "before" ? current.previousCursor : current.nextCursor;
      if (cursor === null) return;

      const boundary =
        direction === "before"
          ? topSentinelElementRef.current
          : bottomSentinelElementRef.current;
      const rect = boundary?.getBoundingClientRect();
      const viewport = listViewport(scrollRootRef.current);
      const background =
        rect && (rect.top >= viewport.bottom || rect.bottom <= viewport.top);
      // A transition per frame can keep adding rows from an old filter while
      // the new URL is being applied. Only pause work outside the viewport.
      const list = sourceRef.current;
      const covered =
        list.kind === "remote" &&
        list.preferReplica &&
        rect &&
        (rect.top > viewport.bottom + window.innerHeight ||
          rect.bottom < viewport.top - window.innerHeight);
      if (covered || (background && editing.current)) {
        deferredAppend.current = true;
        return;
      }
      const publish = (
        update: (value: InfiniteListState<T>) => InfiniteListState<T>,
      ) => {
        // Work in the 7x/10x overscan band must yield to navigation and typing.
        if (background) startTransition(() => commit(update));
        else commit(update);
      };

      const generation = generationRef.current;
      const controller = new AbortController();
      inFlightRef.current[direction] = { controller, cursor, generation };
      // Local slices resolve in the same task. Only a remote read can leave
      // the user waiting for the next block.
      if (list.kind === "remote")
        publish((value) => ({
          ...value,
          [direction]: { loading: true, error: null },
        }));

      try {
        const pending = loadSlice(list, direction, cursor, controller.signal);
        const slice = await (list.kind === "remote"
          ? trackCatalogRead(pending)
          : pending);
        if (generation !== generationRef.current || controller.signal.aborted) {
          return;
        }

        validatePinnedIdentity(sourceRef.current, slice);
        const existingKeys = collectKeys(
          stateRef.current.chunks,
          getKeyRef.current,
        );
        const incomingKeys = new Set<string>();
        for (const item of slice.items) {
          const key = normalizeKey(getKeyRef.current(item));
          if (incomingKeys.has(key) || existingKeys.has(key)) {
            throw new Error("The server returned a duplicate stable item key.");
          }
          incomingKeys.add(key);
        }

        const continuation =
          direction === "before" ? slice.previousCursor : slice.nextCursor;
        if (continuation === cursor) {
          throw new Error("The server returned a cursor that did not advance.");
        }
        if (
          continuation !== null &&
          consumedRef.current[direction].has(continuation)
        ) {
          throw new Error("The server returned a cursor cycle.");
        }
        if (slice.items.length === 0 && continuation !== null) {
          throw new Error("The server returned an empty slice without an end.");
        }

        if (direction === "before" && slice.items.length > 0) {
          pendingAnchorRef.current = captureAnchor();
        }
        consumedRef.current[direction].add(cursor);
        const chunk = slice.items.length > 0 ? makeChunk(slice.items) : null;

        publish((value) => {
          const chunks = chunk
            ? direction === "before"
              ? [chunk, ...value.chunks]
              : [...value.chunks, chunk]
            : value.chunks;
          const shown = countItems(chunks);
          const reachedEnd = direction === "after" && continuation === null;
          return {
            ...value,
            chunks,
            previousCursor:
              direction === "before" ? continuation : value.previousCursor,
            nextCursor: direction === "after" ? continuation : value.nextCursor,
            total: value.total ?? slice.total,
            [direction]: IDLE_DIRECTION,
            liveMessage: reachedEnd
              ? messagesRef.current.complete
              : messagesRef.current.loaded(shown, value.total ?? slice.total),
            revision: value.revision + (chunk ? 1 : 0),
          };
        });
      } catch (error) {
        if (
          generation !== generationRef.current ||
          controller.signal.aborted ||
          isAbortError(error)
        ) {
          return;
        }
        if (
          error instanceof InfiniteListSourceError &&
          isStaleProblemCode(error.code) &&
          onStaleRef.current
        ) {
          if (!staleResetStartedRef.current) {
            staleResetStartedRef.current = true;
            const problem: InfiniteListStaleProblem = {
              code: error.code,
              message: error.message,
            };
            publish((value) => ({
              ...value,
              [direction]: IDLE_DIRECTION,
              liveMessage: error.message,
            }));
            onStaleRef.current(problem);
          }
          return;
        }
        const errorMessage = getErrorMessage(error);
        publish((value) => ({
          ...value,
          [direction]: { loading: false, error: errorMessage },
          liveMessage: `${messagesRef.current.loadFailed} ${errorMessage}`,
        }));
      } finally {
        const active = inFlightRef.current[direction];
        if (
          active?.controller === controller &&
          active.generation === generation
        ) {
          inFlightRef.current[direction] = null;
        }
      }
    },
    [captureAnchor, commit, makeChunk, paused],
  );
  useLayoutEffect(() => {
    loadDirectionRef.current = (direction) => {
      void loadDirection(direction);
    };
  }, [loadDirection]);

  const updateMeasuredHeight = useCallback(
    (chunkId: string, height: number) => {
      if (!Number.isFinite(height) || height <= 0) return;
      commit((value) => {
        const index = value.chunks.findIndex((chunk) => chunk.id === chunkId);
        if (index < 0) return value;
        const chunk = value.chunks[index];
        if (
          chunk.measuredHeight !== null &&
          Math.abs(chunk.measuredHeight - height) < 0.5
        ) {
          return value;
        }
        const chunks = [...value.chunks];
        chunks[index] = { ...chunk, measuredHeight: height };
        return { ...value, chunks };
      });
    },
    [commit],
  );

  const setChunkRendered = useCallback(
    (chunkId: string, rendered: boolean) => {
      const value = stateRef.current;
      const index = value.chunks.findIndex((chunk) => chunk.id === chunkId);
      if (index < 0 || value.chunks[index].rendered === rendered) return;
      const element = chunkElementsRef.current.get(chunkId);
      if (!element) return;

      const anchor = captureAnchor();
      if (!rendered) {
        const activeElement = document.activeElement;
        if (activeElement && element.contains(activeElement)) return;
        if (element.querySelector("details[open]")) return;
        if (anchor?.chunkId === chunkId) return;
        const height =
          value.chunks[index].measuredHeight ??
          element.getBoundingClientRect().height;
        if (!Number.isFinite(height) || height <= 0) return;
        pendingAnchorRef.current = anchor;
        commit((current) => {
          const currentIndex = current.chunks.findIndex(
            (chunk) => chunk.id === chunkId,
          );
          if (currentIndex < 0 || !current.chunks[currentIndex].rendered) {
            return current;
          }
          const chunks = [...current.chunks];
          chunks[currentIndex] = {
            ...chunks[currentIndex],
            rendered: false,
            measuredHeight: height,
          };
          return { ...current, chunks, revision: current.revision + 1 };
        });
        return;
      }

      pendingAnchorRef.current = anchor;
      commit((current) => {
        const currentIndex = current.chunks.findIndex(
          (chunk) => chunk.id === chunkId,
        );
        if (currentIndex < 0 || current.chunks[currentIndex].rendered) {
          return current;
        }
        const chunks = [...current.chunks];
        chunks[currentIndex] = { ...chunks[currentIndex], rendered: true };
        return { ...current, chunks, revision: current.revision + 1 };
      });
    },
    [captureAnchor, commit],
  );

  const handleIntersectionEntries = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        const boundary = element.dataset.infiniteBoundary as
          ListLoadDirection | undefined;
        if (boundary) {
          boundaryIntersectingRef.current[boundary] = entry.isIntersecting;
          if (entry.isIntersecting) loadDirectionRef.current(boundary);
          continue;
        }
        const chunkId = element.dataset.infiniteChunkId;
        if (chunkId) setChunkRendered(chunkId, entry.isIntersecting);
      }
    },
    [setChunkRendered],
  );

  const runGeometryCheck = useCallback(() => {
    fallbackFrameRef.current = null;
    const viewport = listViewport(scrollRootRef.current);
    const top = topSentinelElementRef.current;
    const bottom = bottomSentinelElementRef.current;
    if (top) {
      const intersects = isWithinPrefetchBand(
        top.getBoundingClientRect(),
        viewport,
      );
      boundaryIntersectingRef.current.before = intersects;
      if (intersects) loadDirectionRef.current("before");
    }
    if (bottom) {
      const intersects = isWithinPrefetchBand(
        bottom.getBoundingClientRect(),
        viewport,
      );
      boundaryIntersectingRef.current.after = intersects;
      if (intersects) loadDirectionRef.current("after");
    }
    for (const [chunkId, element] of chunkElementsRef.current) {
      const rect = element.getBoundingClientRect();
      if (
        stateRef.current.chunks.find((chunk) => chunk.id === chunkId)?.rendered
      ) {
        updateMeasuredHeight(chunkId, rect.height);
      }
      setChunkRendered(chunkId, isWithinPrefetchBand(rect, viewport));
    }
  }, [setChunkRendered, updateMeasuredHeight]);

  const scheduleGeometryCheck = useCallback(() => {
    if (fallbackFrameRef.current !== null) return;
    fallbackFrameRef.current = window.requestAnimationFrame(runGeometryCheck);
  }, [runGeometryCheck]);

  const preferReplica = source.kind === "remote" && source.preferReplica;
  useEffect(() => {
    // A failed or delayed copy may leave the sentinel inside the same
    // observer margin. Retry without needing another scroll event.
    if (!preferReplica && deferredAppend.current) scheduleGeometryCheck();
  }, [preferReplica, scheduleGeometryCheck]);

  const isEmpty =
    state.total === 0 ||
    (state.chunks.length === 0 &&
      state.previousCursor === null &&
      state.nextCursor === null);

  useEffect(() => {
    if (isEmpty || paused) return;
    let timer: ReturnType<typeof setTimeout>;
    const resume = () => {
      editing.current = false;
      if (deferredAppend.current) scheduleGeometryCheck();
      deferredAppend.current = false;
    };
    const edit = () => {
      editing.current = true;
      clearTimeout(timer);
      timer = setTimeout(resume, 120);
    };
    const scroll = () => {
      if (deferredAppend.current) scheduleGeometryCheck();
    };
    document.addEventListener("input", edit, true);
    document.addEventListener("pointerdown", edit, true);
    document.addEventListener("keydown", edit, true);
    // Assistive activation can dispatch a click without a pointer or key event.
    document.addEventListener("click", edit, true);
    const scrollTarget = scrollRootRef.current ?? window;
    scrollTarget.addEventListener("scroll", scroll, { passive: true });
    return () => {
      document.removeEventListener("input", edit, true);
      document.removeEventListener("pointerdown", edit, true);
      document.removeEventListener("keydown", edit, true);
      document.removeEventListener("click", edit, true);
      scrollTarget.removeEventListener("scroll", scroll);
      clearTimeout(timer);
      editing.current = false;
      deferredAppend.current = false;
    };
  }, [isEmpty, paused, scheduleGeometryCheck, source.kind]);

  useEffect(() => {
    if (isEmpty || paused) return;

    if (typeof window.IntersectionObserver === "function") {
      let observer: IntersectionObserver | null = null;
      let resizeFrame: number | null = null;

      const connectObserver = () => {
        observer?.disconnect();
        boundaryIntersectingRef.current = { before: false, after: false };
        observer = new window.IntersectionObserver(handleIntersectionEntries, {
          // The document observer's margins are clipped by a scrolling popup.
          root: scrollRootRef.current,
          rootMargin: infiniteListPrefetchRootMargin(window.innerHeight),
          threshold: 0,
        });
        intersectionObserverRef.current = observer;
        if (topSentinelElementRef.current) {
          observer.observe(topSentinelElementRef.current);
        }
        if (bottomSentinelElementRef.current) {
          observer.observe(bottomSentinelElementRef.current);
        }
        for (const element of chunkElementsRef.current.values()) {
          observer.observe(element);
        }
      };
      const handleViewportResize = () => {
        if (resizeFrame !== null) return;
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = null;
          connectObserver();
        });
      };

      connectObserver();
      window.addEventListener("resize", handleViewportResize);
      return () => {
        window.removeEventListener("resize", handleViewportResize);
        if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame);
        observer?.disconnect();
        if (intersectionObserverRef.current === observer) {
          intersectionObserverRef.current = null;
        }
      };
    }

    const scrollTarget = scrollRootRef.current ?? window;
    scrollTarget.addEventListener("scroll", scheduleGeometryCheck, {
      passive: true,
    });
    window.addEventListener("resize", scheduleGeometryCheck);
    scheduleGeometryCheck();
    return () => {
      scrollTarget.removeEventListener("scroll", scheduleGeometryCheck);
      window.removeEventListener("resize", scheduleGeometryCheck);
      if (fallbackFrameRef.current !== null) {
        window.cancelAnimationFrame(fallbackFrameRef.current);
        fallbackFrameRef.current = null;
      }
    };
    // Filtering can keep both old and new boundaries inside the same viewport.
    // Reobserve the new source so resetting its intersection flags cannot leave
    // pagination idle waiting for a threshold crossing that will never happen.
  }, [
    handleIntersectionEntries,
    isEmpty,
    paused,
    scheduleGeometryCheck,
    sourceIdentity,
  ]);

  useEffect(() => {
    const root = rootElementRef.current;
    if (isEmpty || !root) return;

    const recheckProtectedChunks = () => scheduleGeometryCheck();
    const recheckClosedDisclosure = (event: Event) => {
      const details = event.target;
      if (details instanceof HTMLDetailsElement && !details.open) {
        scheduleGeometryCheck();
      }
    };
    root.addEventListener("focusout", recheckProtectedChunks);
    root.addEventListener("toggle", recheckClosedDisclosure, true);
    return () => {
      root.removeEventListener("focusout", recheckProtectedChunks);
      root.removeEventListener("toggle", recheckClosedDisclosure, true);
    };
  }, [isEmpty, scheduleGeometryCheck]);

  useEffect(() => {
    if (isEmpty || typeof window.ResizeObserver !== "function") return;
    const observer = new window.ResizeObserver((entries) => {
      for (const entry of entries) {
        const chunkId = (entry.target as HTMLElement).dataset.infiniteChunkId;
        if (chunkId) updateMeasuredHeight(chunkId, entry.contentRect.height);
      }
    });
    resizeObserverRef.current = observer;
    for (const element of chunkElementsRef.current.values()) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
      if (resizeObserverRef.current === observer)
        resizeObserverRef.current = null;
    };
  }, [isEmpty, updateMeasuredHeight]);

  useLayoutEffect(() => {
    restoreAnchor();
    if (typeof window.IntersectionObserver !== "function") {
      scheduleGeometryCheck();
      return;
    }
    for (const direction of ["before", "after"] as const) {
      if (!boundaryIntersectingRef.current[direction]) continue;
      window.requestAnimationFrame(() => {
        const element =
          direction === "before"
            ? topSentinelElementRef.current
            : bottomSentinelElementRef.current;
        if (
          element &&
          isWithinPrefetchBand(
            element.getBoundingClientRect(),
            listViewport(scrollRootRef.current),
          )
        ) {
          loadDirectionRef.current(direction);
        } else {
          boundaryIntersectingRef.current[direction] = false;
        }
      });
    }
  }, [restoreAnchor, scheduleGeometryCheck, state.revision]);

  const rootRef = useCallback((node: HTMLElement | null) => {
    rootElementRef.current = node;
    scrollRootRef.current =
      node?.closest<HTMLElement>("[data-infinite-scroll-root]") ?? null;
  }, []);
  const topSentinelRef = useCallback((node: HTMLElement | null) => {
    const previous = topSentinelElementRef.current;
    if (previous && previous !== node) {
      intersectionObserverRef.current?.unobserve(previous);
    }
    topSentinelElementRef.current = node;
    if (node) intersectionObserverRef.current?.observe(node);
  }, []);
  const bottomSentinelRef = useCallback((node: HTMLElement | null) => {
    const previous = bottomSentinelElementRef.current;
    if (previous && previous !== node) {
      intersectionObserverRef.current?.unobserve(previous);
    }
    bottomSentinelElementRef.current = node;
    if (node) intersectionObserverRef.current?.observe(node);
  }, []);
  const chunkRef = useCallback((chunkId: string, node: HTMLElement | null) => {
    const previous = chunkElementsRef.current.get(chunkId);
    if (previous && previous !== node) {
      intersectionObserverRef.current?.unobserve(previous);
      resizeObserverRef.current?.unobserve(previous);
    }
    if (!node) {
      chunkElementsRef.current.delete(chunkId);
      return;
    }
    chunkElementsRef.current.set(chunkId, node);
    intersectionObserverRef.current?.observe(node);
    resizeObserverRef.current?.observe(node);
  }, []);

  const shownCount = countItems(state.chunks);
  return {
    chunks: state.chunks,
    total: state.total,
    shownCount,
    isEmpty,
    isBusy: state.before.loading || state.after.loading,
    hasReachedStart: state.previousCursor === null,
    hasReachedEnd: state.nextCursor === null,
    before: state.before,
    after: state.after,
    liveMessage: state.liveMessage,
    rootRef,
    topSentinelRef,
    bottomSentinelRef,
    chunkRef,
    pauseOffscreenAppend,
    retryBefore: () => loadDirectionRef.current("before"),
    retryAfter: () => loadDirectionRef.current("after"),
  };
}

/* eslint-disable react-hooks/refs -- The headless hook intentionally returns callback refs beside render state. */
export function InfiniteList<T>({
  renderChunk,
  emptyFallback = null,
  className,
  chunkClassName,
  ariaLabel,
  contentRole = "list",
  showComplete,
  ...options
}: InfiniteListProps<T>) {
  const t = useTranslations();
  const stream = useInfiniteList(options);
  if (stream.isEmpty) return <>{emptyFallback}</>;

  return (
    <div ref={stream.rootRef} aria-busy={stream.isBusy} data-infinite-list="">
      <p
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        role="status"
        data-infinite-list-status=""
      >
        {stream.liveMessage}
      </p>
      <BoundaryStatus
        direction="before"
        status={stream.before}
        messages={{ ...defaultMessages(t), ...options.messages }}
        retry={stream.retryBefore}
      />
      <div
        ref={stream.topSentinelRef}
        data-infinite-boundary="before"
        data-infinite-list-sentinel="before"
        className="h-px"
        aria-hidden="true"
      />
      <div className={className} role={contentRole} aria-label={ariaLabel}>
        {stream.chunks.map((chunk, chunkIndex) => {
          const previousChunk = findNonEmptyChunk(
            stream.chunks,
            chunkIndex,
            -1,
          );
          const nextChunk = findNonEmptyChunk(stream.chunks, chunkIndex, 1);
          return (
            <ListChunk
              // Preserve anchors when the online slice becomes a local replica.
              key={
                chunk.items.length
                  ? normalizeKey(options.getKey(chunk.items[0]))
                  : chunk.id
              }
              chunkId={chunk.id}
              items={chunk.items}
              rendered={chunk.rendered}
              measuredHeight={chunk.measuredHeight}
              chunkIndex={chunkIndex}
              isFirstChunk={chunkIndex === 0}
              isLastChunk={chunkIndex === stream.chunks.length - 1}
              previousItem={previousChunk?.items.at(-1)}
              nextItem={nextChunk?.items[0]}
              bindChunk={stream.chunkRef}
              className={chunkClassName}
              role={contentRole === "list" ? "presentation" : undefined}
              renderChunk={renderChunk}
            />
          );
        })}
      </div>
      <div
        ref={stream.bottomSentinelRef}
        data-infinite-boundary="after"
        data-infinite-list-sentinel="after"
        className="h-px"
        aria-hidden="true"
      />
      <BoundaryStatus
        direction="after"
        status={stream.after}
        messages={{ ...defaultMessages(t), ...options.messages }}
        retry={stream.retryAfter}
      />
      {stream.hasReachedEnd &&
        (showComplete ?? options.source.kind === "remote") && (
          <p className="py-5 text-center text-xs text-[var(--text-muted)]">
            {{ ...defaultMessages(t), ...options.messages }.complete}
          </p>
        )}
    </div>
  );
}
/* eslint-enable react-hooks/refs */

// Height measurements and appended chunks must not recreate every existing card.
function Chunk<T>({
  chunkId,
  items,
  rendered,
  measuredHeight,
  chunkIndex,
  isFirstChunk,
  isLastChunk,
  previousItem,
  nextItem,
  bindChunk,
  className,
  role,
  renderChunk,
}: InfiniteChunkRenderContext<T> & {
  items: T[];
  rendered: boolean;
  measuredHeight: number | null;
  bindChunk: (id: string, node: HTMLElement | null) => void;
  className?: string;
  role?: "presentation";
  renderChunk: InfiniteListProps<T>["renderChunk"];
}) {
  const ref = useCallback(
    (node: HTMLDivElement | null) => bindChunk(chunkId, node),
    [bindChunk, chunkId],
  );
  const content = useMemo(
    () =>
      rendered
        ? renderChunk(items, {
            chunkId,
            chunkIndex,
            isFirstChunk,
            isLastChunk,
            previousItem,
            nextItem,
          })
        : null,
    [
      rendered,
      renderChunk,
      items,
      chunkId,
      chunkIndex,
      isFirstChunk,
      isLastChunk,
      previousItem,
      nextItem,
    ],
  );
  return (
    <div
      ref={ref}
      className={className}
      role={role}
      data-infinite-chunk-id={chunkId}
      data-infinite-list-chunk=""
    >
      {rendered ? (
        content
      ) : (
        <div
          data-infinite-spacer=""
          data-infinite-list-spacer=""
          aria-hidden="true"
          style={{ height: measuredHeight ?? 0 }}
        />
      )}
    </div>
  );
}
const ListChunk = memo(Chunk) as typeof Chunk;

function BoundaryStatus({
  direction,
  status,
  messages,
  retry,
}: {
  direction: ListLoadDirection;
  status: InfiniteListDirectionStatus;
  messages: InfiniteListMessages;
  retry: () => void;
}) {
  if (status.loading) {
    return (
      <p
        className="py-3 text-center text-xs text-[var(--text-muted)]"
        role="status"
      >
        {direction === "before"
          ? messages.loadingBefore
          : messages.loadingAfter}
      </p>
    );
  }
  if (!status.error) return null;
  return (
    <div
      className="flex items-center justify-center gap-3 py-3 text-xs text-[var(--status-danger)]"
      role="alert"
    >
      <span>
        {messages.loadFailed} {status.error}
      </span>
      <button
        type="button"
        onClick={retry}
        className="px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
      >
        {direction === "before" ? messages.retryBefore : messages.retryAfter}
      </button>
    </div>
  );
}

function createInitialState<T>(
  source: InfiniteListSource<T>,
  identity: string,
  generation: number,
  getKey: (item: T) => StableKey,
  previous?: InfiniteListState<T>,
): InfiniteListState<T> {
  const slice = getInitialSlice(source);
  const state: InfiniteListState<T> = {
    identity,
    windowIdentity: source.kind === "local" ? source.windowIdentity : undefined,
    generation,
    chunks: slice.items.length
      ? [
          {
            id: `infinite-chunk-${generation}-0`,
            items: slice.items,
            rendered: true,
            measuredHeight: null,
          },
        ]
      : [],
    previousCursor: slice.previousCursor,
    nextCursor: slice.nextCursor,
    total: slice.total,
    before: IDLE_DIRECTION,
    after: IDLE_DIRECTION,
    liveMessage: "",
    revision: 0,
  };
  // Only keep the mounted range of a verified prefix. Replace every item
  // with its fresh projection and derive the continuation from the new list.
  if (
    source.kind !== "local" ||
    !source.windowIdentity ||
    previous?.windowIdentity !== source.windowIdentity ||
    source.initialChunkIndex ||
    previous.previousCursor !== null ||
    !previous.chunks.length
  )
    return state;
  const size = normalizeChunkSize(source.chunkSize);
  const chunks: InfiniteListChunk<T>[] = [];
  for (const old of previous.chunks) {
    const start = chunks.length * size;
    const items = source.items.slice(start, start + size);
    if (
      items.length !== old.items.length ||
      items.some((item, index) => getKey(item) !== getKey(old.items[index]))
    )
      return state;
    chunks.push({ ...old, items });
  }
  return {
    ...state,
    chunks,
    nextCursor:
      chunks.length * size < source.items.length
        ? makeLocalCursor(chunks.length)
        : null,
  };
}

function getInitialSlice<T>(source: InfiniteListSource<T>): ListSlice<T> {
  if (source.kind === "remote") return source.initialSlice;
  if (source.items.length === 0) {
    return {
      items: [],
      previousCursor: null,
      nextCursor: null,
      total: 0,
    };
  }
  const chunkSize = normalizeChunkSize(source.chunkSize);
  const chunkCount = Math.ceil(source.items.length / chunkSize);
  const requestedIndex = source.initialChunkIndex ?? 0;
  const index = Math.max(
    0,
    Math.min(requestedIndex, Math.max(0, chunkCount - 1)),
  );
  return getLocalSlice(source.items, chunkSize, index);
}

async function loadSlice<T>(
  source: InfiniteListSource<T>,
  direction: ListLoadDirection,
  cursor: string,
  signal: AbortSignal,
): Promise<ListSlice<T>> {
  if (source.kind === "local") {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const index = parseLocalCursor(cursor);
    return getLocalSlice(
      source.items,
      normalizeChunkSize(source.chunkSize),
      index,
    );
  }

  const url = new URL(source.endpoint, window.location.href);
  url.searchParams.delete("before");
  url.searchParams.delete("after");
  url.searchParams.set(direction, cursor);
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      isObject(body) && typeof body.message === "string"
        ? body.message
        : `Request failed with status ${response.status}.`;
    const code =
      isObject(body) && isProblemCode(body.code) ? body.code : "query_failed";
    throw new InfiniteListSourceError(code, message);
  }
  if (!isListSlice(body))
    throw new Error("The server returned an invalid slice.");
  return body as ListSlice<T>;
}

/** A terminal first page can be sorted before the replica finishes restoring. */
export function isCompleteCatalogSlice<T>(
  slice: ListSlice<T>,
  getKey: (item: T) => StableKey,
) {
  return (
    slice.previousCursor === null &&
    slice.nextCursor === null &&
    slice.total === slice.items.length &&
    new Set(slice.items.map(getKey)).size === slice.total
  );
}

/** Materialize a pinned result for whole-result operations such as table sorting. */
export async function loadCompleteList<T>(
  source: RemoteCursorListSource<T>,
  getKey: (item: T) => string | number,
  signal: AbortSignal,
): Promise<T[]> {
  const items = new Map(
    source.initialSlice.items.map((item) => [getKey(item), item]),
  );
  const seen = new Set<string>();
  let cursor = source.initialSlice.nextCursor;
  while (cursor !== null) {
    if (seen.has(cursor))
      throw new Error("The server repeated a catalog cursor.");
    seen.add(cursor);
    const slice = await loadSlice(source, "after", cursor, signal);
    validatePinnedIdentity(source, slice);
    for (const item of slice.items) items.set(getKey(item), item);
    cursor = slice.nextCursor;
  }
  if (
    source.initialSlice.total !== undefined &&
    items.size !== source.initialSlice.total
  )
    throw new Error("The catalog result is incomplete.");
  return [...items.values()];
}

function validatePinnedIdentity<T>(
  source: InfiniteListSource<T>,
  slice: ListSlice<T>,
) {
  if (source.kind !== "remote") return;
  const initial = source.initialSlice;
  if (
    initial.datasetVersionId !== undefined &&
    slice.datasetVersionId !== initial.datasetVersionId
  ) {
    throw new InfiniteListSourceError(
      "stream_mismatch",
      "The catalog dataset changed while loading this list.",
    );
  }
  if (
    initial.assetDatasetVersionId !== undefined &&
    slice.assetDatasetVersionId !== initial.assetDatasetVersionId
  ) {
    throw new InfiniteListSourceError(
      "stream_mismatch",
      "The asset dataset changed while loading this list.",
    );
  }
}

function getLocalSlice<T>(
  items: readonly T[],
  chunkSize: number,
  index: number,
): ListSlice<T> {
  const chunkCount = Math.ceil(items.length / chunkSize);
  if (index < 0 || index >= chunkCount) {
    throw new Error("The local list cursor is outside the available items.");
  }
  return {
    items: items.slice(index * chunkSize, (index + 1) * chunkSize),
    previousCursor: index > 0 ? makeLocalCursor(index - 1) : null,
    nextCursor: index + 1 < chunkCount ? makeLocalCursor(index + 1) : null,
    total: items.length,
  };
}

function normalizeChunkSize(chunkSize: number | undefined): number {
  if (chunkSize === undefined) return INFINITE_LIST_LOCAL_CHUNK_SIZE;
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1) {
    throw new Error(
      "Local infinite-list chunkSize must be a positive integer.",
    );
  }
  return chunkSize;
}

function makeLocalCursor(index: number): string {
  return `local:${index}`;
}

function parseLocalCursor(cursor: string): number {
  const match = /^local:(\d+)$/.exec(cursor);
  if (!match) throw new Error("The local list cursor is invalid.");
  return Number(match[1]);
}

function getSourceIdentity<T>(
  source: InfiniteListSource<T>,
  getKey: (item: T) => StableKey,
): string {
  if (source.identity) return `${source.kind}:${source.identity}`;
  if (source.kind === "remote") {
    const slice = source.initialSlice;
    return [
      "remote",
      source.endpoint,
      slice.datasetVersionId ?? "",
      slice.assetDatasetVersionId ?? "",
      slice.total ?? "",
      slice.items.length ? normalizeKey(getKey(slice.items[0])) : "",
      slice.items.length ? normalizeKey(getKey(slice.items.at(-1)!)) : "",
    ].join("|");
  }
  return [
    "local",
    source.items.length,
    normalizeChunkSize(source.chunkSize),
    source.initialChunkIndex ?? 0,
    source.items.length ? normalizeKey(getKey(source.items[0])) : "",
    source.items.length ? normalizeKey(getKey(source.items.at(-1)!)) : "",
  ].join("|");
}

function collectKeys<T>(
  chunks: readonly InfiniteListChunk<T>[],
  getKey: (item: T) => StableKey,
): Set<string> {
  const keys = new Set<string>();
  for (const chunk of chunks) {
    for (const item of chunk.items) keys.add(normalizeKey(getKey(item)));
  }
  return keys;
}

function normalizeKey(key: StableKey): string {
  return `${typeof key}:${String(key)}`;
}

function countItems<T>(chunks: readonly InfiniteListChunk<T>[]): number {
  return chunks.reduce((total, chunk) => total + chunk.items.length, 0);
}

function findNonEmptyChunk<T>(
  chunks: readonly InfiniteListChunk<T>[],
  startIndex: number,
  step: -1 | 1,
): InfiniteListChunk<T> | undefined {
  for (
    let index = startIndex + step;
    index >= 0 && index < chunks.length;
    index += step
  ) {
    if (chunks[index].items.length) return chunks[index];
  }
  return undefined;
}

function listViewport(root: HTMLElement | null) {
  return (
    root?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
  );
}

function isWithinPrefetchBand(
  rect: DOMRect,
  viewport: Pick<DOMRect, "top" | "bottom">,
): boolean {
  const { before, after } = infiniteListPrefetchMargins(window.innerHeight);
  return (
    rect.bottom >= viewport.top - before && rect.top <= viewport.bottom + after
  );
}

function isListSlice(value: unknown): value is ListSlice<unknown> {
  if (!isObject(value) || !Array.isArray(value.items)) return false;
  return (
    isNullableString(value.previousCursor) &&
    isNullableString(value.nextCursor) &&
    (value.total === undefined ||
      (typeof value.total === "number" && Number.isSafeInteger(value.total))) &&
    (value.datasetVersionId === undefined ||
      typeof value.datasetVersionId === "string") &&
    (value.assetDatasetVersionId === undefined ||
      typeof value.assetDatasetVersionId === "string")
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class InfiniteListSourceError extends Error {
  constructor(
    readonly code: InfiniteListProblem["code"],
    message: string,
  ) {
    super(message);
    this.name = "InfiniteListSourceError";
  }
}

function isProblemCode(value: unknown): value is InfiniteListProblem["code"] {
  return (
    value === "invalid_request" ||
    value === "invalid_cursor" ||
    value === "stream_mismatch" ||
    value === "dataset_unavailable" ||
    value === "query_failed"
  );
}

function isStaleProblemCode(
  value: InfiniteListProblem["code"],
): value is InfiniteListStaleProblem["code"] {
  return (
    value === "invalid_cursor" ||
    value === "stream_mismatch" ||
    value === "dataset_unavailable"
  );
}
