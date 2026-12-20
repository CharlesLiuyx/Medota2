"use client";

import { DamageType } from "./damage-type";
import { useEffect, useRef, useState } from "react";
import { viewportTurns } from "@/browser/viewport-assets";
import { formatAttributeEnum } from "@/domain/attribute-enums";
import { gameLocale } from "@/i18n/config";
import { useLocale, useTranslations } from "@/i18n/provider";
import type {
  AttributeOwner,
  OwnerAttributes,
} from "@/server/services/attribute-catalog";
import { useDeferredResource } from "./deferred-resource";
import { useRelease } from "./release-navigation";
import Link from "./version-link";

function matchesOwner(data: OwnerAttributes, url: string) {
  const params = new URL(url, window.location.origin).searchParams;
  return (
    Array.isArray(data.references) &&
    (["release", "dataset", "kind", "owner"] as const).every(
      (k) => data[k] === params.get(k),
    )
  );
}

export function OwnerAttributeList({ kind, owner, dataset }: AttributeOwner) {
  const release = useRelease();
  if (!release) return null;
  const url =
    "/api/attributes/owner?" +
    new URLSearchParams({ release, dataset, kind, owner });
  return <References key={url} url={url} />;
}

function References({ url }: { url: string }) {
  const t = useTranslations();
  const locale = gameLocale(useLocale());
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = details.current;
    if (!element || open || near || typeof IntersectionObserver === "undefined")
      return;
    let pending: AbortController | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        pending?.abort();
        if (!entries.at(-1)?.isIntersecting) return;
        // A short detail can fit on one screen. Don't build the complete
        // attribute snapshot when someone is just passing through.
        pending = new AbortController();
        const { signal } = pending;
        void viewportTurns(signal)(500).then((ready) => {
          if (ready && !signal.aborted) setNear(true);
        });
      },
      { rootMargin: "160px" },
    );
    observer.observe(element);
    return () => {
      pending?.abort();
      observer.disconnect();
    };
  }, [open, near]);
  const { result, feedback } = useDeferredResource<OwnerAttributes>(
    url,
    open ? "foreground" : near ? "background" : null,
    matchesOwner,
  );
  const references = result?.data.references;
  if (!open && references?.length === 0) return null;
  return (
    <details
      ref={details}
      className="mt-5 bg-[#182127]/65 p-4 text-xs"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">
        {t("完整属性引用")}
        {references && " · " + references.length}
      </summary>
      {open &&
        (!references ? (
          feedback
        ) : !references.length ? (
          <p>{t("尚无记录")}</p>
        ) : (
          <>
            <p className="my-3 text-[var(--text-muted)]">
              {t("查看该对象全部已收录数值与属性")}
            </p>
            <dl className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
              {references.map(({ id, field, value, zh, en, enumValues }) => (
                <div
                  key={`${id}:${field}`}
                  className="flex justify-between gap-3 py-2"
                >
                  <dt className="min-w-0">
                    <Link
                      prefetch={false}
                      className="break-words text-[#c4a16a]"
                      href={`/attributes/${encodeURIComponent(id)}`}
                    >
                      {locale === "en" ? en : zh}
                    </Link>
                    <span className="block break-all text-[var(--text-muted)]">
                      {field}
                    </span>
                  </dt>
                  <dd className="min-w-0 max-w-[60%] text-right font-data [overflow-wrap:anywhere]">
                    <DamageType code={value}>
                      {t(formatAttributeEnum(value, enumValues, locale))}
                    </DamageType>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ))}
    </details>
  );
}
