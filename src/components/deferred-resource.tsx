"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  browserResources,
  loadBrowserResource,
  resourceKey,
  verifyResourceResponse,
} from "@/browser/resources";
import { useTranslations } from "@/i18n/provider";
import { useRouter } from "next/navigation";
import type { ResourcePriority } from "@/lib/resource-cache";
/** Mount inside an opened tooltip/details so unopened evidence never requests or renders. */
export function DeferredResource<T>({
  url,
  children,
}: {
  url: string;
  children: (value: T) => ReactNode;
}) {
  const { result, feedback } = useDeferredResource<T>(url, "foreground");
  return result ? children(result.data) : feedback;
}

export function useDeferredResource<T>(
  url: string,
  priority: ResourcePriority | null,
  matches?: (value: T, url: string) => boolean,
  initial?: T,
) {
  const t = useTranslations();
  const [result, setResult] = useState<{ url: string; data: T }>();
  const [failure, setFailure] = useState<{ url: string; stale: boolean }>();
  const failed = failure?.url === url;
  const stale = failed && failure.stale;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (initial && url) {
      try {
        if (!matches || matches(initial, url)) {
          const key = resourceKey(["change-resource/1", url]);
          if (!browserResources.has(key)) browserResources.set(key, initial);
        }
      } catch {
        // Unverified documents can display inline data without caching it.
      }
      return;
    }
    if (!priority || result?.url === url) return;
    let disposed = false;
    const load = async () => {
      const data = await loadBrowserResource<T>(
        resourceKey(["change-resource/1", url]),
        async () => {
          const response = await fetch(url, {
            signal: AbortSignal.timeout(30_000),
          });
          if (response.status === 409) throw new StaleResourceError();
          if (!response.ok) throw new Error("Evidence request failed");
          verifyResourceResponse(response);
          const data = (await response.json()) as T;
          if (matches && !matches(data, url)) throw new StaleResourceError();
          return data;
        },
        priority,
      );
      if (!disposed) {
        setResult({ url, data });
        setFailure(undefined);
      }
    };
    void load().catch((error) => {
      if (!disposed) {
        setFailure({ url, stale: error instanceof StaleResourceError });
      }
    });
    return () => {
      disposed = true;
    };
  }, [url, attempt, matches, priority, result?.url, initial]);
  const feedback = (
    <p role={failed ? "alert" : "status"}>
      {t(
        stale
          ? "资料版本已更新，请刷新页面。"
          : failed
            ? "资料加载失败。"
            : "正在加载资料…",
      )}
      {stale ? (
        <RefreshResource />
      ) : (
        failed && (
          <button
            type="button"
            className="ml-2 underline"
            onClick={() => {
              setFailure(undefined);
              setAttempt((value) => value + 1);
            }}
          >
            {t("重试")}
          </button>
        )
      )}
    </p>
  );
  return { result: result?.url === url ? result : undefined, feedback, failed };
}

function RefreshResource() {
  const router = useRouter();
  const t = useTranslations();
  return (
    <button
      type="button"
      className="ml-2 underline"
      onClick={() => router.refresh()}
    >
      {t("刷新页面")}
    </button>
  );
}
class StaleResourceError extends Error {}
