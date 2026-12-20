"use client";
import { InlineAbilityName } from "./inline-ability-name";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/provider";
import { searchKinds, type SearchResults } from "@/domain/search/results";
import {
  browserResources,
  resourceKey,
  verifyResourceResponse,
} from "@/browser/resources";
import { useRelease } from "./release-navigation";
import Link from "./version-link";
import { SearchInput } from "./ui/search-input";

export function CatalogSearch() {
  const t = useTranslations(),
    lang = useLocale(),
    release = useRelease();
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState("");
  const [index, setIndex] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    data?: SearchResults;
  }>();
  const key =
    open && release && query.trim()
      ? new URLSearchParams({
          q: query.trim(),
          lang,
          release,
          ...(kind ? { kind } : {}),
        }).toString()
      : "";
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.isComposing &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      input.current?.focus();
      input.current?.select();
    }
  }, [open]);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    async function search() {
      try {
        const cacheKey = resourceKey(["catalog-search/1", key]);
        const hit = browserResources.peek(cacheKey) as
          SearchResults | undefined;
        if (hit) {
          if (!controller.signal.aborted) setResponse({ key, data: hit });
          return;
        }
        // Coalesce a burst of edits without delaying a repeat query.
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 16);
          controller.signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
        if (controller.signal.aborted) return;
        const r = await fetch("/api/catalog/search?" + key, {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15_000),
          ]),
        });
        verifyResourceResponse(r);
        if (!r.ok) throw new Error("Search failed");
        const data: SearchResults = await r.json();
        if (data.release !== release)
          throw new Error("Search version mismatch");
        if (controller.signal.aborted) return;
        if (data.missing.length === 0)
          browserResources.set(cacheKey, data, 60_000);
        setResponse({ key, data });
      } catch {
        if (!controller.signal.aborted) setResponse({ key });
      }
    }
    void search();
    return () => controller.abort();
  }, [key, release]);
  const current = response?.key === key ? response : undefined;
  const hits = current?.data?.hits ?? [],
    selected = hits[index];
  useEffect(() => {
    if (selected)
      document
        .getElementById("catalog-hit-" + index)
        ?.scrollIntoView({ block: "nearest" });
  }, [index, selected]);
  function resultName(hit: SearchResults["hits"][number]) {
    return hit.kind === "abilities" && current?.data ? (
      <InlineAbilityName
        internalName={hit.id}
        assetVersion={current.data.assetDatasetVersionId}
      >
        {hit.name}
      </InlineAbilityName>
    ) : (
      hit.name
    );
  }
  function close() {
    dialog.current?.close();
  }
  return (
    <>
      <button
        type="button"
        title={t("全局搜索") + " · ⌘/Ctrl K"}
        aria-label={t("全局搜索")}
        className="inline-flex h-7 min-w-7 items-center justify-center gap-1 px-1 text-xs text-[var(--text-secondary)] hover:text-white"
        onClick={() => setOpen(true)}
      >
        <Search size={15} />
        <kbd className="hidden xl:inline">⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label={t("全局搜索")}
        onClose={() => {
          setOpen(false);
          setResponse(undefined);
          setIndex(0);
        }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,620px)] overflow-auto rounded-md border border-white/15 bg-[#141e27] p-3 text-xs text-[var(--text-primary)] shadow-xl backdrop:bg-black/60"
      >
        <div className="flex items-center gap-2">
          <Search size={16} />
          <SearchInput
            ref={input}
            role="combobox"
            aria-label={t("全局搜索")}
            aria-controls="catalog-hits"
            aria-expanded={!!hits.length}
            aria-activedescendant={
              selected ? "catalog-hit-" + index : undefined
            }
            value={query}
            placeholder={t("输入名称、别称或拼音…")}
            className="h-9 min-w-0 flex-1 bg-white/5 px-2 text-sm"
            onQuery={(value) => {
              setQuery(value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (!hits.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(
                  (index + (e.key === "ArrowDown" ? 1 : -1) + hits.length) %
                    hits.length,
                );
              }
              if (e.key === "Enter" && selected) {
                e.preventDefault();
                document.getElementById("catalog-open")?.click();
              }
            }}
          />
          <button
            type="button"
            aria-label={t("关闭")}
            className="p-2"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        <div className="my-2 flex flex-wrap gap-1">
          {Object.entries({ "": "全部", ...searchKinds }).map(([k, label]) => (
            <button
              type="button"
              key={k}
              aria-pressed={kind === k}
              className="rounded px-2 py-1.5 aria-pressed:bg-white/10 aria-pressed:text-[#e4c584]"
              onClick={() => {
                setKind(k);
                setIndex(0);
                input.current?.focus();
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <p role="status" className="text-[var(--text-secondary)]">
          {!release
            ? t("版本未收录")
            : !key
              ? t("按 ↑ ↓ 预览，回车打开，Esc 返回")
              : !current
                ? t("正在搜索…")
                : !current.data
                  ? t("搜索失败，请重试")
                  : current.data.missing.length
                    ? t("部分图鉴不可用") +
                      " · " +
                      current.data.missing
                        .map((k) => t(searchKinds[k]))
                        .join(" / ")
                    : hits.length
                      ? t("每类最多预览 5 项")
                      : t("没有匹配结果")}
        </p>
        <div
          role="listbox"
          id="catalog-hits"
          aria-label={t("搜索结果")}
          className="my-2 max-h-[38dvh] overflow-auto"
        >
          {hits.map((hit, i) => (
            <button
              type="button"
              key={hit.kind + ":" + hit.id}
              role="option"
              tabIndex={-1}
              id={"catalog-hit-" + i}
              aria-selected={index === i}
              onClick={() => {
                setIndex(i);
                input.current?.focus({ preventScroll: true });
              }}
              className="flex w-full gap-3 px-2 py-2 text-left hover:bg-white/5 aria-selected:bg-white/10"
            >
              <span className="text-[#e4c584]">{t(searchKinds[hit.kind])}</span>
              <strong>{resultName(hit)}</strong>
            </button>
          ))}
        </div>
        {selected && (
          <div
            className="space-y-2 border-t border-white/10 pt-2"
            aria-live="polite"
          >
            <strong>{resultName(selected)}</strong>
            <p className="break-words text-[var(--text-secondary)]">
              {selected.detail || t("说明待补充")}
            </p>
            <div className="flex gap-4 text-[#e4c584]">
              <Link
                id="catalog-open"
                prefetch={false}
                href={
                  "/" + selected.kind + "/" + encodeURIComponent(selected.id)
                }
                onNavigate={close}
              >
                {t("打开详情")} ↗
              </Link>
              <Link
                prefetch={false}
                href={
                  "/" + selected.kind + "?q=" + encodeURIComponent(query.trim())
                }
                onNavigate={close}
              >
                {t("查看全部结果")}
              </Link>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
