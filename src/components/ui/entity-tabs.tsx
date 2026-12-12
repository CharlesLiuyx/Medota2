"use client";

import { useHeroTabNavigation } from "../hero-tab-cache";
import { TabPreload } from "../tab-preload";
import { useLinkStatus } from "next/link";
import Link from "@/components/version-link";
import { useTranslations } from "@/i18n/provider";
import { useRef, useEffect } from "react";
import { usePathname } from "next/navigation";

const entities = [
  { href: "/heroes", label: "英雄", match: "/heroes" },
  { href: "/abilities", label: "技能", match: "/abilities" },
  { href: "/units", label: "单位", match: "/units" },
  { href: "/items", label: "物品", match: "/items" },
  { href: "/attributes", label: "属性", match: "/attributes" },
  { href: "/map", label: "地图", match: "/map" },
  { href: "/changes", label: "变化", match: "/changes" },
] as const;

export function EntityTabs() {
  const pathname = usePathname();
  const links = entities.map((entity) => ({
    ...entity,
    active: pathname.startsWith(entity.match),
  }));
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const reveal = () => {
      const link = nav.querySelector('[aria-current="page"]');
      if (!link) return;
      const a = link.getBoundingClientRect(),
        b = nav.getBoundingClientRect();
      if (a.left < b.left || a.right > b.right)
        nav.scrollLeft += a.left - b.left + (a.width - b.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);
  const navigateHero = useHeroTabNavigation();
  const t = useTranslations();
  return (
    <nav
      ref={ref}
      aria-label={t("图鉴分类")}
      className="flex h-full min-w-0 items-stretch overflow-x-auto"
    >
      <TabPreload />
      {links.map((entity) => {
        const active = entity.active;
        return (
          <Link
            key={entity.href}
            href={entity.href}
            prefetch
            onNavigate={(event) => {
              if (entity.href === "/heroes" && navigateHero?.())
                event.preventDefault();
            }}
            aria-current={active ? "page" : undefined}
            className={`relative flex shrink-0 min-h-7 items-center px-1 text-xs font-semibold uppercase tracking-wide sm:tracking-[0.14em] sm:px-3 ${active ? "bg-white/5 text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
          >
            <TabLabel label={t(entity.label)} />
          </Link>
        );
      })}
    </nav>
  );
}

function TabLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return (
    <span aria-busy={pending} data-tab-pending={pending || undefined}>
      {label}
      {pending && (
        <span
          aria-hidden
          className="absolute inset-x-1.5 bottom-0 h-0.5 bg-[var(--text-primary)]"
        />
      )}
    </span>
  );
}
