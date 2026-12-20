import type { HeroStatRow } from "@/domain/hero-stats";
import type { Locale } from "@/i18n/locale";
import { createTranslator } from "@/i18n/messages";
import type { getItemOverview } from "@/server/repositories/items";
import { labels, numbers, type TooltipAbility } from "./dota";
import { attributePreview, type EntityPreview } from "./entity-preview";

export function abilityProse(
  abilities: readonly TooltipAbility[],
  tokens: Record<string, string>,
) {
  return [
    ...abilities.flatMap((a) => [
      a.description,
      a.shard_description,
      a.scepter_description,
      a.lore,
    ]),
    ...Object.values(tokens),
  ]
    .join("\n")
    .toLowerCase();
}

/** Send only matching objects from the same snapshot, never a second catalog. */
export function abilityReferences(
  prose: string,
  heroes: HeroStatRow[],
  assetVersion: string,
  items: ReturnType<typeof getItemOverview>,
  locale: Locale,
) {
  const t = createTranslator(locale);
  const result: EntityPreview[] = [];
  const mentioned = (name: string) =>
    name.length >= 2 && prose.includes(name.toLowerCase());
  for (const hero of heroes) {
    const key = hero.internal_name;
    if (!mentioned(hero.name) || !key.startsWith("npc_dota_hero_")) continue;
    result.push({
      key,
      kind: "hero",
      name: hero.name,
      href: `/heroes/${key.slice("npc_dota_hero_".length)}`,
      icon: `/valve-assets/hero/${key}?v=${assetVersion}`,
      description: [hero.primary_attribute, hero.attack_type]
        .map((value) => labels[String(value)])
        .filter(Boolean)
        .map((label) => t(label))
        .join(" · "),
      facts: [
        ["基础力量", "base_strength"],
        ["基础敏捷", "base_agility"],
        ["基础智力", "base_intelligence"],
        ["基础移动速度", "movement_speed"],
      ].map(([label, field]) => ({
        label: t(label),
        value: numbers(hero[field], locale),
        entity: attributePreview("hero", key, field, t(label), t),
      })),
    });
  }
  return {
    entities: result,
    itemReferences: items.then((overview) =>
      referencedItems(overview, locale, mentioned, t),
    ),
  };
}

function referencedItems(
  items: Awaited<ReturnType<typeof getItemOverview>>,
  locale: Locale,
  mentioned: (name: string) => boolean,
  t: ReturnType<typeof createTranslator>,
) {
  const result: EntityPreview[] = [];
  const lang = locale === "en" ? "en" : "zh";
  for (const item of items.snapshot?.items ?? []) {
    const name = lang === "en" ? item.enName : item.zhName;
    if (item.category === "recipe" || !mentioned(name)) continue;
    const key = item.internalName;
    result.push({
      key,
      name,
      kind: "item",
      href: `/items/${key}`,
      icon:
        items.imageVersion && !items.missingIcons.includes(key)
          ? `/valve-assets/item/${key}?v=${items.imageVersion}`
          : undefined,
      description: item.descriptions[lang],
      facts: item.stats.slice(0, 6).map((stat) => ({
        label: stat[lang],
        value: stat.value,
        entity: attributePreview(
          "item",
          key,
          stat.key,
          stat[lang],
          t,
          stat.labelToken,
        ),
      })),
    });
  }
  return result;
}
