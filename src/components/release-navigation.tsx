"use client";
import { useLocalePreview } from "@/i18n/locale-preview";
import { releaseLabel } from "@/presentation/releases";
import {
  LanguageSwitcher,
  Message,
  useLocale,
  useTranslations,
} from "@/i18n/provider";

import Link from "next/link";

import { withLocale, isLocale } from "@/i18n/locale";
import {
  createContext,
  useContext,
  useOptimistic,
  startTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReleaseIndex } from "@/domain/releases";
import { canonicalReleaseId, withRelease } from "@/domain/releases";
import { CompactSelect } from "./ui/compact-select";
const ReleaseContext = createContext<string | null>(null);
export function ReleaseNavigation({
  index,
  children,
}: {
  index: ReleaseIndex;
  children: ReactNode;
}) {
  const params = useSearchParams();
  return (
    <ReleaseContext
      value={
        params.get("release")
          ? canonicalReleaseId(index, params.get("release")!)
          : index.defaultRelease
      }
    >
      {children}
    </ReleaseContext>
  );
}
export function useRelease() {
  return useContext(ReleaseContext);
}
export function VersionLink({ href, ...props }: ComponentProps<typeof Link>) {
  const release = useRelease();
  const locale = useLocale();
  const objectQuery =
    typeof href === "string"
      ? {}
      : typeof href.query === "string"
        ? Object.fromEntries(new URLSearchParams(href.query))
        : (href.query ?? {});
  return (
    <Link
      prefetch={false}
      {...props}
      href={
        typeof href === "string"
          ? withLocale(withRelease(href, release), locale)
          : href.pathname?.startsWith("/") &&
              !href.pathname.startsWith("//") &&
              !href.pathname.startsWith("/api/") &&
              !href.host &&
              !href.protocol
            ? {
                ...href,
                query: {
                  ...(release ? { release } : {}),
                  ...objectQuery,
                  lang: isLocale(objectQuery.lang) ? objectQuery.lang : locale,
                },
              }
            : href
      }
    />
  );
}
/** Keep the controls responsive while the page, links and saved language
 * continue to describe the last committed route. A second choice supersedes
 * the first navigation, including edits to the other selector. */
export function PageSelectors({ index }: { index: ReleaseIndex }) {
  const t = useTranslations();
  const lang = useLocale();
  const release = useRelease();
  const router = useRouter();
  useLocalePreview(router);
  const [selection, setSelection] = useOptimistic({ lang, release });
  const change = (next: typeof selection) => {
    const url = new URL(window.location.href);
    url.searchParams.set("lang", next.lang);
    if (next.release && next.release !== release) {
      url.searchParams.set("release", next.release);
      url.searchParams.delete("version");
    }
    startTransition(() => {
      setSelection(next);
      router.push(url.pathname + url.search + url.hash, {
        scroll: next.release !== release,
      });
    });
  };
  return (
    <>
      <LanguageSwitcher
        value={selection.lang}
        pending={selection.lang !== lang}
        onChange={(lang) => change({ ...selection, lang })}
      />
      {!index.releases.length ? (
        <span className="text-[10px] text-[var(--text-muted)]">
          {t("版本未收录")}
        </span>
      ) : (
        <div className="shrink-0" aria-busy={selection.release !== release}>
          <CompactSelect
            label={t("全局版本")}
            hideLabel
            className="release-select"
            value={release ?? ""}
            onValueChange={(release) => change({ ...selection, release })}
          >
            {!index.releases.some((r) => r.id === release) && (
              <option value={release ?? ""} disabled>
                {t("版本无效")}
              </option>
            )}
            {index.releases.map((r) => (
              <option key={r.id} value={r.id}>
                {releaseLabel(r, lang)}
              </option>
            ))}
          </CompactSelect>
        </div>
      )}
    </>
  );
}
export function MissingReleaseCoverage({
  kind,
  reason,
}: {
  kind: string;
  reason?: string | null;
}) {
  const t = useTranslations();
  return (
    <main className="mx-auto min-h-[70vh] max-w-[var(--content-max)] px-4 py-16">
      <h1 className="text-xl">
        <Message
          id="该版本的{value0}资料未收录"
          values={{
            value0: kind,
          }}
        />
      </h1>
      <p role="status" className="mt-3 text-sm text-[var(--text-muted)]">
        {reason ? t(reason) : t("请在顶栏选择覆盖这类资料的版本。")}
      </p>
    </main>
  );
}
