import {
  AbilityTooltip,
  HeroAbilityLink,
  HeroBuildProvider,
  HeroOverview,
  HeroRankValue,
  HeroReferenceProvider,
  HeroReferenceText,
  HeroSectionNav,
  HeroSkillGrid,
  HeroStatRelation,
  HeroUpgradeChoice,
  InlineAbilityName,
  OwnerAttributeList,
  ShadowrazeCard,
} from "@/components/hero-detail-controls";
import {
  abilityProse,
  abilityReferences,
} from "@/presentation/ability-references";
import { AbilityText } from "@/components/ability-text";
import {
  firstSkillImages,
  HERO_SKILL_ROW_SIZE,
} from "@/domain/viewport-assets";
import { valveImageProps } from "@/components/valve-asset-image-loader";
import { preload } from "react-dom";
import { Fragment } from "react";
import { headers } from "next/headers";
import { heroInventorySource } from "@/server/services/hero-inventory";
import { getItemOverview } from "@/server/repositories/items";
import { adaptHeroTalents } from "@/presentation/hero-talents";
import { HERO_STATS_FIELDS } from "@/presentation/hero-stats";
import { packHeroRankings } from "@/presentation/hero-stat-rankings";
import { AttributeLink } from "@/components/attribute-link";
import { SourceLanguageNotice } from "@/i18n/provider";
import { getRequestGameLocale } from "@/i18n/server";
import { getTranslations } from "@/i18n/server";
import { Message } from "@/i18n/provider";
import { getRequestLocale } from "@/i18n/server";
import { resolvePageRelease } from "@/server/services/releases";
import { MissingReleaseCoverage } from "@/components/release-navigation";
import { HeroFacetSection } from "@/components/hero-facet-section";
import { PageInfoTooltip } from "@/components/ui/page-info-tooltip";
import type { Metadata } from "next";
import Link from "@/components/version-link";
import { TabLink } from "@/components/hero-tab-cache";
import { notFound } from "next/navigation";
import { HeroCrest } from "@/components/hero-crest";
import {
  abilityWithUpgrades,
  heroUpgradeTargets,
  upgradeBranch,
  upgradeDescription,
  upgradeKinds,
  upgradeTextValues,
} from "@/presentation/ability-upgrades";
import {
  getCatalogMeta,
  getHeroProfile,
  getHeroRankingRows,
} from "@/server/repositories/heroes";
import { getHeroSpellbook } from "@/server/repositories/abilities";
import {
  abilityTooltipTokens,
  getGameLocalization,
} from "@/server/services/game-localization";
import {
  displayName,
  gameText,
  labels,
  numbers,
  textValues,
} from "@/presentation/dota";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    lang?: string;
    release?: string | string[];
  }>;
};
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const locale = await getRequestLocale();
  const t = await getTranslations();
  const query = await searchParams;
  const selected = await resolvePageRelease(
    `/heroes/${(await params).slug}`,
    query,
  );
  const detail = selected?.catalogId
    ? await getHeroProfile((await params).slug, selected.catalogId)
    : null;
  const lang = await getRequestGameLocale();
  return {
    title: t("{value0} · 英雄", {
      value0: displayName(
        detail?.localizations.find((l) => l.locale === lang)?.display_name,
        t("英雄详情"),
        undefined,
        locale,
      ),
    }),
  };
}
export default async function HeroDetailPage({ params, searchParams }: Props) {
  const locale = await getRequestLocale();
  const t = await getTranslations();
  const { slug } = await params;
  const lang = await getRequestGameLocale();
  const selected = await resolvePageRelease(
    `/heroes/${slug}`,
    await searchParams,
  );
  if (selected && !selected.catalogId)
    return <MissingReleaseCoverage kind={t("英雄")} />;
  const catalogId = selected?.catalogId ?? undefined;
  const admitted = await getCatalogMeta(catalogId);
  if (!admitted) notFound();
  const { datasetVersionId, sourceCommit } = admitted;
  const [detail, spellbook, tokens, rankingHeroes] = await Promise.all([
    getHeroProfile(slug, catalogId),
    getHeroSpellbook(admitted, slug, lang),
    getGameLocalization(datasetVersionId, sourceCommit, lang),
    getHeroRankingRows(datasetVersionId, lang),
  ]);
  if (!detail) notFound();
  const { hero, meta } = detail;
  const local =
    detail.localizations.find((l) => l.locale === lang) ??
    detail.localizations[0];
  const name = displayName(
    local?.display_name,
    t("英雄名称待补充"),
    undefined,
    locale,
  );
  // Item links and equipment use the same snapshot. Neither must delay the
  // hero name, controls, stats or spellbook during a client navigation.
  const itemOverview = getItemOverview(datasetVersionId, false);
  const inventory = Promise.all([headers(), itemOverview]).then(
    ([request, items]) =>
      heroInventorySource(
        items,
        String(hero.primary_attribute),
        request.get("sec-fetch-dest"),
      ),
  );
  // Keep the original slot order when a skill has several current bindings.
  const byName = new Map<string, (typeof spellbook)[number]>();
  for (const skill of spellbook) {
    if (skill.relation_kind === "talent") continue;
    if (!byName.has(skill.internal_name) || skill.relation_kind === "loadout")
      byName.set(skill.internal_name, skill);
  }
  const unique = [...byName.values()];
  const skills = unique.filter(
    (a) =>
      a.purpose?.status !== "retired" &&
      a.purpose?.status !== "unverified" &&
      a.internal_name !== "generic_hidden" &&
      (a.relation_kind !== "declared_in_hero_file" ||
        !a.is_hidden ||
        a.is_granted_by_scepter ||
        a.is_granted_by_shard),
  );
  const cardTokens = abilityTooltipTokens(tokens, skills);
  const shadowrazes = [1, 2, 3].map((range) =>
    skills.find(
      (ability) => ability.internal_name === `nevermore_shadowraze${range}`,
    ),
  );
  const combinedShadowrazes =
    slug === "nevermore" && shadowrazes.every(Boolean);
  const visibleSkills = combinedShadowrazes
    ? skills.filter(
        (ability) =>
          !["nevermore_shadowraze2", "nevermore_shadowraze3"].includes(
            ability.internal_name,
          ),
      )
    : skills;
  // Emit hints with the page data so the first visible icons need not wait
  // for hydration. Match the shortcuts and skill cards, including on retina.
  const firstRow = firstSkillImages(visibleSkills, meta.assetDatasetVersionId);
  for (const asset of firstRow) {
    const { src, srcSet, sizes } = valveImageProps(asset);
    preload(src, { as: "image", imageSrcSet: srcSet, imageSizes: sizes });
  }
  const talents = [
    ...new Map(
      spellbook
        .filter((a) => a.relation_kind === "talent")
        .map((a) => [a.source_slot, a]),
    ).values(),
  ].sort((a, b) => a.ordinal - b.ordinal);
  const facets = detail.facets;
  const groups: Array<{
    title: string;
    rows: Array<[string, unknown, string?, string?]>;
  }> = [
    {
      title: t("攻击"),
      rows: [
        [
          t("基础攻击力"),
          `${numbers(hero.base_attack_damage_min, locale)} – ${numbers(hero.base_attack_damage_max, locale)}`,
          undefined,
          "base_attack_damage_min",
        ],
        [t("基础攻击间隔"), hero.attack_rate, t("秒"), "attack_rate"],
        [
          t("攻击前摇"),
          hero.attack_animation_point,
          t("秒"),
          "attack_animation_point",
        ],
        [t("攻击距离"), hero.attack_range, undefined, "attack_range"],
        [
          t("基础攻击速度"),
          hero.base_attack_speed,
          undefined,
          "base_attack_speed",
        ],
        [t("弹道速度"), hero.projectile_speed, undefined, "projectile_speed"],
      ],
    },
    {
      title: t("防御与恢复"),
      rows: [
        [t("基础生命值"), hero.base_health, undefined, "base_health"],
        [
          t("基础生命恢复"),
          hero.base_health_regen,
          t("/ 秒"),
          "base_health_regen",
        ],
        [t("基础魔法值"), hero.base_mana, undefined, "base_mana"],
        [t("基础魔法恢复"), hero.base_mana_regen, t("/ 秒"), "base_mana_regen"],
        [t("基础护甲"), hero.base_armor, undefined, "base_armor"],
        [t("基础魔法抗性"), hero.magic_resistance, "%", "magic_resistance"],
      ],
    },
    {
      title: t("移动与视野"),
      rows: [
        [t("移动速度"), hero.movement_speed, undefined, "movement_speed"],
        [t("转身速率"), hero.turn_rate, undefined, "turn_rate"],
        [t("白天视野"), hero.day_vision, undefined, "day_vision"],
        [t("夜间视野"), hero.night_vision, undefined, "night_vision"],
      ],
    },
  ];
  return (
    <main className="hero-detail mx-auto max-w-[var(--content-max)] px-4 py-3 sm:px-6">
      <div className="flex justify-between text-xs text-[var(--text-secondary)]">
        <TabLink href="/heroes">{t("← 全部英雄")}</TabLink>
        <Link
          prefetch={false}
          href={
            "/research?hero=" + encodeURIComponent(String(hero.internal_name))
          }
        >
          {t("对局研究")} →
        </Link>
      </div>
      <HeroReferenceProvider
        abilities={skills}
        firstSkillSources={firstRow.map(({ src }) => src)}
        {...abilityReferences(
          abilityProse(spellbook, cardTokens) +
            "\n" +
            facets
              .map(
                (f) =>
                  tokens[
                    `dota_tooltip_facet_${f.facet_key}_description`.toLowerCase()
                  ],
              )
              .join("\n")
              .toLowerCase(),
          rankingHeroes,
          meta.assetDatasetVersionId,
          itemOverview,
          locale,
        )}
        tokens={cardTokens}
        assetVersion={meta.assetDatasetVersionId}
      >
        <HeroBuildProvider
          key={`${meta.datasetVersionId}:${slug}`}
          abilities={skills}
          sourceCommit={meta.sourceCommit}
          catalogVersion={meta.datasetVersionId}
          heroSlug={slug}
          abilityImageVersion={meta.assetDatasetVersionId}
          inventoryRequest={inventory}
          attackType={String(hero.attack_type)}
          talents={adaptHeroTalents(
            talents,
            spellbook,
            meta.sourceCommit,
            locale,
          )}
        >
          <HeroSectionNav
            hasActiveFacets={facets.some((facet) => !facet.deprecated)}
            assetVersion={meta.assetDatasetVersionId}
            skills={visibleSkills.map((ability) => ({
              internalName: ability.internal_name,
              name: displayName(
                ability.display_name,
                undefined,
                undefined,
                locale,
              ),
            }))}
          />
          <HeroOverview
            rankingHeroes={packHeroRankings(rankingHeroes)}
            heroName={name}
            sourceCommit={meta.sourceCommit}
            hero={Object.fromEntries(
              HERO_STATS_FIELDS.map((key) => [key, hero[key]]),
            )}
            intro={
              <Fragment key="intro">
                <HeroCrest
                  key="portrait"
                  name={name}
                  attribute={String(hero.primary_attribute)}
                  large
                  src={`/valve-assets/hero/${hero.internal_name}?v=${encodeURIComponent(meta.assetDatasetVersionId)}`}
                />
                <div key="identity">
                  <div className="hero-intro-heading">
                    <h1 className="text-lg font-semibold leading-tight sm:text-xl">
                      {name}
                    </h1>
                    <SourceLanguageNotice sourceLocale={local?.locale} />
                    <p className="text-[11px] text-[#cbb27c]">
                      {t(labels[String(hero.primary_attribute)])} ·{" "}
                      {t(labels[String(hero.attack_type)])}
                    </p>
                    {local?.hype && (
                      <PageInfoTooltip label={t("英雄介绍")}>
                        {gameText(local.hype, undefined, locale)}
                      </PageInfoTooltip>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                    <span>
                      <Message
                        id="操作难度 {value0}{value1}"
                        values={{
                          value0: "◆".repeat(Number(hero.complexity)),
                          value1: "◇".repeat(3 - Number(hero.complexity)),
                        }}
                      />
                    </span>
                    {detail.roles.map((r) => (
                      <span key={r.role}>
                        {t(labels[r.role])} {"▰".repeat(r.role_level)}
                      </span>
                    ))}
                  </div>
                </div>
              </Fragment>
            }
            stats={
              <div key="stats" className="grid gap-4 sm:grid-cols-3">
                {groups.map((group) => (
                  <section key={group.title} className="min-w-0">
                    <h3 className="mb-2 text-sm font-medium text-[#d8c49a]">
                      {group.title}
                    </h3>
                    <dl className="skill-values">
                      {group.rows.map(([label, v, unit, field]) => (
                        <HeroStatRelation
                          key={label}
                          field={field!}
                          tooltipAnchor
                        >
                          <dt>
                            <AttributeLink
                              kind="hero"
                              owner={String(hero.internal_name)}
                              field={field!}
                              value={v == null ? undefined : String(v)}
                            >
                              {label}
                            </AttributeLink>
                          </dt>
                          <dd>
                            <HeroRankValue
                              stat={`raw:${field}`}
                              label={label}
                              endStat={
                                field === "base_attack_damage_min"
                                  ? "raw:base_attack_damage_max"
                                  : undefined
                              }
                            >
                              {typeof v === "string" && v.includes("–")
                                ? v
                                : numbers(v, locale)}
                              {unit ? ` ${unit}` : ""}
                            </HeroRankValue>
                          </dd>
                        </HeroStatRelation>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
            }
          />
          <section id="abilities" className="mt-4">
            <h2 className="game-heading">{t("英雄技能")}</h2>
            <div className="my-3 grid gap-2 text-sm md:grid-cols-2">
              {upgradeKinds.map((kind) => {
                const targets = heroUpgradeTargets(visibleSkills, kind);
                const scepter = kind === "scepter";
                const options: Record<string, string[]> = {};
                for (const skill of targets) {
                  const id = upgradeBranch(skill, kind);
                  if (id)
                    (options[id] ??= []).push(
                      displayName(
                        skill.display_name,
                        undefined,
                        undefined,
                        locale,
                      ),
                    );
                }
                return (
                  <div
                    key={kind}
                    id={`upgrade-${kind}`}
                    data-hero-upgrade={kind}
                    className="flex scroll-mt-24 flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-white/[.035] px-3 py-2"
                  >
                    <Link
                      className="text-[#e2c184] hover:underline"
                      href={
                        scepter
                          ? "/items/item_ultimate_scepter"
                          : "/items/item_aghanims_shard"
                      }
                    >
                      {scepter ? t("阿哈利姆神杖") : t("阿哈利姆魔晶")}
                    </Link>
                    {targets.map((skill) => (
                      <HeroAbilityLink
                        key={skill.internal_name}
                        className="text-[#a5d3ff] hover:underline"
                        internalName={skill.internal_name}
                      >
                        <InlineAbilityName
                          internalName={skill.internal_name}
                          assetVersion={meta.assetDatasetVersionId}
                        >
                          {displayName(
                            skill.display_name,
                            undefined,
                            undefined,
                            locale,
                          )}
                        </InlineAbilityName>
                      </HeroAbilityLink>
                    ))}
                    {Object.keys(options).length > 0 && (
                      <HeroUpgradeChoice kind={kind} options={options} />
                    )}
                    {targets.length > 0 && (
                      <details className="basis-full text-xs leading-5 text-[var(--text-secondary)]">
                        <summary className="cursor-pointer hover:text-white">
                          {scepter ? t("神杖说明") : t("魔晶说明")}
                        </summary>
                        {targets.map((skill) => {
                          const { ability } = abilityWithUpgrades(skill, {
                            scepter,
                            shard: !scepter,
                          });
                          const values = upgradeTextValues(
                            skill,
                            ability,
                            kind,
                            locale,
                          );
                          return (
                            <p
                              key={skill.internal_name}
                              className="mt-1 whitespace-pre-line"
                            >
                              <strong>
                                <HeroAbilityLink
                                  internalName={skill.internal_name}
                                >
                                  <InlineAbilityName
                                    internalName={skill.internal_name}
                                    assetVersion={meta.assetDatasetVersionId}
                                  >
                                    {displayName(
                                      skill.display_name,
                                      undefined,
                                      values,
                                      locale,
                                    )}
                                  </InlineAbilityName>
                                </HeroAbilityLink>
                              </strong>
                              {" · "}
                              <AbilityText
                                text={gameText(
                                  upgradeDescription(skill, kind),
                                  values,
                                  locale,
                                )}
                              />
                            </p>
                          );
                        })}
                      </details>
                    )}
                    {!targets.length && (
                      <span>{t("该升级的效果说明暂未提供。")}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <p
              id="hero-learning"
              className="mb-2 text-xs text-[var(--text-muted)]"
            >
              {t(
                "选择高阶技能会同步提高英雄等级；降低英雄等级会调整技能与天赋。",
              )}
            </p>
            <HeroSkillGrid>
              {visibleSkills.map((a, index) =>
                combinedShadowrazes &&
                a.internal_name === "nevermore_shadowraze1" ? (
                  <ShadowrazeCard
                    key={a.internal_name}
                    firstRow={index < HERO_SKILL_ROW_SIZE}
                    abilities={[
                      shadowrazes[0]!,
                      shadowrazes[1]!,
                      shadowrazes[2]!,
                    ]}
                    tokens={cardTokens}
                    assetVersion={meta.assetDatasetVersionId}
                    lang={lang}
                  />
                ) : (
                  <AbilityTooltip
                    key={a.internal_name}
                    ability={a}
                    firstRow={index < HERO_SKILL_ROW_SIZE}
                    adjustableLevel
                    tokens={cardTokens}
                    assetVersion={meta.assetDatasetVersionId}
                    lang={lang}
                  />
                ),
              )}
            </HeroSkillGrid>
          </section>
          <HeroFacetSection
            key={`${datasetVersionId}:${slug}`}
            facets={facets}
            locale={locale}
            renderFacet={(facet, index) => {
              const prefix =
                `dota_tooltip_facet_${facet.facet_key}`.toLowerCase();
              return (
                <article key={facet.facet_key} className="facet-panel">
                  <h3 className="text-sm font-medium text-[#e2c184]">
                    {facet.deprecated && (
                      <span className="mr-2 text-xs text-[var(--text-muted)]">
                        {t("历史命石 · 已移除")}
                      </span>
                    )}
                    ◈{" "}
                    {displayName(
                      tokens[prefix],
                      t("命石 {value0} · 名称待补充", {
                        value0: index + 1,
                      }),
                      undefined,
                      locale,
                    )}
                  </h3>
                  <p className="game-description mt-2">
                    <HeroReferenceText
                      text={
                        gameText(
                          tokens[`${prefix}_description`],
                          undefined,
                          locale,
                        ) || t("此命石的效果说明暂未提供。")
                      }
                    />
                  </p>
                  {skills
                    .filter(
                      (a) =>
                        tokens[
                          `dota_tooltip_ability_${a.internal_name}_facet_${facet.facet_key}`.toLowerCase()
                        ],
                    )
                    .map((a) => (
                      <p
                        key={a.internal_name}
                        className="game-description mt-2"
                      >
                        <strong className="text-[#cbb27c]">
                          <HeroReferenceText
                            text={displayName(
                              a.display_name,
                              undefined,
                              undefined,
                              locale,
                            )}
                          />
                          ：
                        </strong>
                        <HeroReferenceText
                          text={gameText(
                            tokens[
                              `dota_tooltip_ability_${a.internal_name}_facet_${facet.facet_key}`.toLowerCase()
                            ],
                            textValues(a.values, a, locale),
                            locale,
                          )}
                        />
                      </p>
                    ))}
                </article>
              );
            }}
          />
        </HeroBuildProvider>
      </HeroReferenceProvider>
      <section id="lore" className="mt-5">
        <h2 className="game-heading">{t("英雄故事")}</h2>
        <p className="dota-panel game-description">
          {gameText(local?.lore, undefined, locale) ||
            t("此英雄的背景故事暂未提供。")}
        </p>
      </section>
      <OwnerAttributeList
        kind="hero"
        owner={String(hero.internal_name)}
        dataset={meta.datasetVersionId}
      />
    </main>
  );
}
