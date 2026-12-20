import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { createTranslator } from "@/i18n/messages";

const grid = "grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3";

export function HeroFacetSection<T extends { deprecated: boolean }>({
  facets,
  locale,
  renderFacet,
}: {
  facets: readonly T[];
  locale: Locale;
  renderFacet: (facet: T, index: number) => ReactNode;
}) {
  const t = createTranslator(locale);
  const active: ReactNode[] = [];
  const removed: ReactNode[] = [];
  facets.forEach((facet, index) => {
    const cards = facet.deprecated ? removed : active;
    cards.push(renderFacet(facet, index));
  });
  const onlyRemoved = removed.length > 0 && active.length === 0;
  return (
    <section id="facets" className="mt-5">
      {!onlyRemoved && <h2 className="game-heading">{t("命石")}</h2>}
      {active.length > 0 && <div className={grid}>{active}</div>}
      {removed.length > 0 && (
        <details className={onlyRemoved ? undefined : "mt-3"}>
          <summary className="cursor-pointer text-sm leading-7 text-[var(--text-secondary)] marker:text-[#e2c184] hover:text-white">
            {onlyRemoved && (
              <h2 className="game-heading mr-2 inline">{t("命石")}</h2>
            )}
            {t("已移除 {count} 项", { count: removed.length })}
          </summary>
          <div className={`mt-2 ${grid}`}>{removed}</div>
        </details>
      )}
      {!facets.length && (
        <p className="dota-panel text-sm text-[var(--text-muted)]">
          {t("当前版本暂无命石说明。")}
        </p>
      )}
    </section>
  );
}
