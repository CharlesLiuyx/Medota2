"use client";
import { SourceText, useLocale } from "@/i18n/provider";
import { Message, useTranslations } from "@/i18n/provider";
import Link from "@/components/version-link";
import { AbilityTypeLabel } from "./ability-type-label";
import { Check, X } from "lucide-react";
import { AbilityValueDetail } from "./value-effects";
import { HoverTooltip } from "./ui/hover-tooltip";
import { DamageType } from "./damage-type";
import { abilityMetric } from "./attribute-icon";
import { AttributeLink } from "./attribute-link";
import { Fragment, useId, useState, type ReactNode } from "react";
import { attributeDefinition } from "@/domain/attributes";
import { heroAbilityLevel, requiredHeroLevel } from "@/domain/hero-abilities";
import { abilityMaxLevel } from "@/presentation/ability-levels";
import {
  abilityWithUpgrades,
  activeUpgrades,
  upgradeKey,
  upgradeDescription,
  upgradeKinds,
  upgradeTextValues,
} from "@/presentation/ability-upgrades";
import { abilityWithTalents } from "@/presentation/ability-talents";
import { useHeroAbilityBuild } from "./hero-build-provider";
import { AbilityText } from "./ability-text";
import { AbilityIcon } from "@/components/ability-icon";
import { PurposeDetails, RoleMark, roleOf, roleStyle } from "./ability-purpose";
import {
  behaviorLabels,
  displayName,
  enumText,
  gameText,
  numbers,
  textValues,
  tooltipValue,
  valueLabel,
  type TooltipAbility,
} from "@/presentation/dota";
function ImmunityValue({ code, label }: { code: unknown; label: string }) {
  const t = useTranslations();
  const flag = (yes: boolean, text: string) => {
    const Icon = yes ? Check : X;
    return (
      <span
        role="img"
        title={text}
        aria-label={text}
        data-boolean={yes}
        className="inline-flex align-middle"
      >
        <Icon
          aria-hidden="true"
          className={yes ? "text-[#92d49b]" : "text-[#ff978d]"}
          size={15}
          strokeWidth={3}
        />
      </span>
    );
  };
  switch (code) {
    case "SPELL_IMMUNITY_ENEMIES_YES":
    case "SPELL_IMMUNITY_ALLIES_YES":
      return flag(true, label);
    case "SPELL_IMMUNITY_ENEMIES_NO":
    case "SPELL_IMMUNITY_ALLIES_NO":
      return flag(false, label);
    case "SPELL_IMMUNITY_ALLIES_YES_ENEMIES_NO":
      return (
        <span className="inline-flex flex-wrap items-center gap-1">
          {t("友方")}
          {flag(true, t("可对减益免疫友军施放"))}
          {t("敌方")}
          {flag(false, t("不无视减益免疫"))}
        </span>
      );
    default:
      return label;
  }
}

export function AbilityTooltip({
  ability: sourceAbility,
  tokens = {},
  assetVersion,
  heading = false,
  controls,
  ownerSlug,
  adjustableLevel = false,
  firstRow = false,
  id,
}: {
  ability: TooltipAbility;
  tokens?: Record<string, string>;
  assetVersion: string;
  lang?: string;
  heading?: boolean;
  controls?: ReactNode;
  ownerSlug?: string;
  adjustableLevel?: boolean;
  firstRow?: boolean;
  id?: string;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const [selectedLevel, setSelectedLevel] = useState(1);
  const levelGroup = useId();
  const maxLevel = abilityMaxLevel(sourceAbility);
  const heroBuild = useHeroAbilityBuild();
  const rule = adjustableLevel
    ? heroBuild?.rules.find((rule) => rule.id === sourceAbility.internal_name)
    : undefined;
  const level =
    rule && heroBuild
      ? heroAbilityLevel(
          heroBuild.build,
          rule,
          heroBuild.rules,
          heroBuild.upgrades,
        )
      : Math.min(selectedLevel, maxLevel ?? 1);
  const selectLevel = (value: number) => {
    if (rule && heroBuild)
      heroBuild.dispatch({ type: "ability", id: rule.id, level: value });
    else setSelectedLevel(value);
  };
  const resetVersion = heroBuild?.resetVersion ?? 0;
  const [lastReset, setLastReset] = useState(resetVersion);
  if (lastReset !== resetVersion) {
    setLastReset(resetVersion);
    setSelectedLevel(1);
  }
  const upgrades =
    adjustableLevel && heroBuild
      ? activeUpgrades(sourceAbility, heroBuild.upgrades, heroBuild.choices)
      : { scepter: false, shard: false };
  const upgradeProjection = abilityWithUpgrades(sourceAbility, upgrades);
  const projection = abilityWithTalents(
    upgradeProjection.ability,
    adjustableLevel ? (heroBuild?.selectedTalents ?? []) : [],
  );
  const ability = projection.ability;
  // Keep the whole comparison vector. The stats projection selects the active
  // rank separately; shared scalars remain a single value.
  const valueLabels: Record<string, string> = {
    abilitycooldown: t("冷却时间"),
    abilitymanacost: t("魔法消耗"),
    abilitycastrange: t("施法距离"),
    abilityduration: t("持续时间"),
    abilitycastpoint: t("施法前摇"),
    abilitydamage: t("伤害"),
    abilitycharges: t("充能次数"),
    abilitychargerestoretime: t("充能恢复时间"),
    abilitychanneltime: t("持续施法"),
    abilityhealthcost: t("生命消耗"),
  };
  const detail = (
    field: string,
    valueLevel: number,
    formatted: string,
    preview?: keyof typeof upgrades,
  ) => {
    const key = field.toLowerCase();
    const token =
      tokens[`dota_tooltip_ability_${ability.internal_name}_${key}`];
    const label =
      valueLabels[key] ??
      valueLabel(field, token, locale, tokens) ??
      t("技能数值");
    const seconds = [
      "abilitycooldown",
      "abilityduration",
      "abilitycastpoint",
      "abilitychargerestoretime",
      "abilitychanneltime",
    ].includes(key);
    return (
      <AbilityValueDetail
        source={sourceAbility}
        field={field}
        label={label}
        level={valueLevel}
        upgrades={upgrades}
        preview={preview}
        unit={
          formatted.includes("%")
            ? "%"
            : seconds || formatted.endsWith(t(" 秒"))
              ? t(" 秒")
              : ""
        }
      />
    );
  };
  const levelValues = (
    formatted: string,
    field: string,
    preview?: keyof typeof upgrades,
    linked = false,
  ) => {
    if (!/\d/u.test(formatted)) return formatted;
    const row = ability.values.find(
      (row) => row.value_key.toLowerCase() === field?.toLowerCase(),
    );
    const levelKey = row?.modifiers?.find(
      (modifier) => modifier.key === "levelkey",
    )?.value;
    const orb = (
      {
        quaslevel: "invoker_quas",
        wexlevel: "invoker_wex",
        exortlevel: "invoker_exort",
      } as Record<string, string>
    )[String(levelKey)];
    const valueRule = heroBuild?.rules.find((rule) => rule.id === orb);
    const valueLevel = levelKey
      ? valueRule && heroBuild
        ? heroAbilityLevel(
            heroBuild.build,
            valueRule,
            heroBuild.rules,
            heroBuild.upgrades,
          )
        : 0
      : level;
    const parts = formatted.split(" / ");
    const count =
      parts.length > 1
        ? Math.max(
            parts.length,
            levelKey ? (valueRule?.maxLevel ?? 1) : (maxLevel ?? 1),
          )
        : 1;
    const content = !adjustableLevel ? (
      formatted
    ) : (
      <span
        className="inline-flex max-w-full flex-wrap justify-end gap-x-1 tabular-nums"
        data-level-values
      >
        {Array.from({ length: count }, (_, index) => {
          const active =
            adjustableLevel &&
            valueLevel > 0 &&
            (count === 1 || index + 1 === valueLevel);
          return (
            <span key={index} className="inline-flex gap-x-1">
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className="font-normal text-[var(--text-muted)]"
                >
                  {" "}
                  /{" "}
                </span>
              )}
              <span
                data-value-level={index + 1}
                data-selected={active ? "true" : undefined}
                aria-current={active ? "true" : undefined}
                className={
                  active
                    ? "rounded-sm bg-[#e4c584]/15 px-1 font-bold text-[#f2d597]"
                    : "text-[var(--text-secondary)]"
                }
              >
                {parts[Math.min(index, parts.length - 1)]}
              </span>
            </span>
          );
        })}
      </span>
    );
    if (linked || (!row && !valueLabels[field.toLowerCase()])) return content;
    return (
      <HoverTooltip
        className="max-w-full cursor-help rounded-sm text-inherit underline decoration-white/25 decoration-dotted underline-offset-4 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#e4c584]"
        avoidAnchor
        content={detail(field, valueLevel, formatted, preview)}
      >
        <span data-value-field={field}>{content}</span>
      </HoverTooltip>
    );
  };
  const renderGameText = (
    input: string | null | undefined,
    values: Record<string, string>,
    preview?: keyof typeof upgrades,
  ): ReactNode => {
    const entries = Object.entries(values);
    const marked = Object.fromEntries(
      entries.map(([key], index) => [key, `\uE000${index}\uE001`]),
    );
    const text = gameText(input, marked, locale);
    if (!text) return null;
    return text.split(/(\uE000\d+\uE001)/u).map((part, index) => {
      const token = /^\uE000(\d+)\uE001$/u.exec(part);
      return (
        <Fragment key={index}>
          {token && entries[Number(token[1])]
            ? levelValues(
                entries[Number(token[1])][1],
                entries[Number(token[1])][0],
                preview,
              )
            : part && <AbilityText text={part} />}
        </Fragment>
      );
    });
  };
  const talentNames = (ids: string[]) =>
    heroBuild?.talents
      .filter((talent) => ids.includes(talent.id))
      .map((talent) => talent.name)
      .join(" · ") ?? "";
  const prefix = `dota_tooltip_ability_${ability.internal_name}`;
  const vals = textValues(ability.values, ability, locale);
  const name = displayName(
    ability.display_name,
    ability.definition_kind === "talent"
      ? t("天赋名称待补充")
      : t("技能名称待补充"),
    vals,
    locale,
  );
  const description = renderGameText(ability.description, vals);
  const attributes = [
    [
      locale === "zh-CN"
        ? attributeDefinition("ability-behavior")!.zh
        : t("技能类型"),
      behaviorLabels(ability.behavior, locale).join("、") ||
        (ability.is_passive ? t("被动") : t("未提供")),
      "AbilityBehavior",
    ],
    [
      t("影响单位"),
      [
        enumText(ability.unit_target_team, locale),
        enumText(ability.unit_target_type, locale),
      ]
        .filter((v) => v !== t("未提供"))
        .join(" · "),
    ],
    [
      t("伤害类型"),
      ability.damage_type ? enumText(ability.damage_type, locale) : "",
      "AbilityUnitDamageType",
    ],
    [
      t("减益免疫"),
      ability.spell_immunity_type === "SPELL_IMMUNITY_ALLIES_YES_ENEMIES_NO"
        ? t("友方")
        : ability.spell_immunity_type
          ? enumText(ability.spell_immunity_type, locale)
          : "",
      "SpellImmunityType",
    ],
    [
      t("驱散类型"),
      ability.spell_dispellable_type
        ? enumText(ability.spell_dispellable_type, locale)
        : "",
      "SpellDispellableType",
    ],
  ].filter(([, v]) => v && v !== t("未提供"));
  const showCooldown =
    ability.cooldown != null &&
    (String(ability.cooldown)
      .split(/\s+/u)
      .some((n) => Number(n) > 0) ||
      upgradeProjection.applied.length > 0 ||
      !ability.is_passive);
  const rows = ability.values
    // AbilityValues is already reflected in the cost line. Keep upgrade previews separate.
    .filter(
      (v) => !showCooldown || v.value_key.toLowerCase() !== "abilitycooldown",
    )
    .map((v) => ({
      ...v,
      label: valueLabel(
        v.value_key,
        tokens[`${prefix}_${v.value_key}`.toLowerCase()],
        locale,
        tokens,
      ),
      formatted: numbers(
        v.level_values.length ? v.level_values : v.scalar_value,
        locale,
      ),
    }))
    .filter(
      (v) =>
        v.label &&
        v.formatted !== t("未提供") &&
        !(
          v.level_values.every((n) => Number(n) === 0) &&
          v.modifiers?.some((m) => m.key.startsWith("special_bonus_"))
        ),
    );
  const basic = [
    [t("施法距离"), ability.cast_range, "AbilityCastRange"],
    [t("施法前摇"), ability.cast_point, "AbilityCastPoint"],
    [t("持续施法"), ability.channel_time, "AbilityChannelTime"],
    [t("伤害"), ability.damage, "AbilityDamage"],
    [t("持续时间"), ability.duration, "AbilityDuration"],
    [t("生命消耗"), ability.health_cost, "AbilityHealthCost"],
    [t("充能次数"), ability.charges, "AbilityCharges"],
    [
      t("充能恢复时间"),
      ability.charge_restore_time,
      "AbilityChargeRestoreTime",
    ],
  ] as const;
  const noteKey = new RegExp(`^${prefix}_note\\d+$`, "u");
  const notes = Object.entries(tokens)
    .filter(([key]) => noteKey.test(key))
    .map(([, v]) => renderGameText(v, vals));
  const mainRole = roleOf(sourceAbility.purpose);
  return (
    <article
      className="dota-tooltip @container"
      data-ultimate={
        ability.is_ultimate && !ability.is_innate ? "true" : undefined
      }
      data-purpose={mainRole}
      style={roleStyle(mainRole)}
      id={id ?? `skill-${ability.internal_name}`}
    >
      <div
        className={
          adjustableLevel
            ? "flex items-start justify-between gap-3 pb-3 @max-[375px]:flex-col"
            : "flex items-center gap-4 pb-4"
        }
        data-ability-header
      >
        <div
          className={
            adjustableLevel
              ? "flex min-w-0 flex-1 items-center gap-3"
              : "contents"
          }
        >
          <AbilityIcon
            internalName={ability.internal_name}
            name={name}
            assetVersion={assetVersion}
            large={heading}
            firstRow={firstRow}
          />
          <div
            data-ability-title
            className={`flex min-w-0 flex-col justify-between gap-1 ${heading ? "min-h-16 sm:min-h-20" : "min-h-14"}`}
          >
            {heading ? (
              <h1 className="text-3xl font-semibold sm:text-4xl">
                <SourceText sourceLocale={ability.sourceLocales?.display_name}>
                  {name}
                </SourceText>
              </h1>
            ) : (
              <h3 className="text-xl leading-tight font-semibold">
                <Link
                  className="hover:text-[#e4c584]"
                  href={`/abilities/${ability.internal_name}`}
                >
                  <SourceText
                    sourceLocale={ability.sourceLocales?.display_name}
                  >
                    {name}
                  </SourceText>
                </Link>
              </h3>
            )}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 tracking-wide text-[#cbb27c]">
              {ability.is_innate ? (
                t("先天技能")
              ) : ability.is_ultimate ? (
                <AbilityTypeLabel ultimate passive={!!ability.is_passive}>
                  {t("终极技能")}
                </AbilityTypeLabel>
              ) : ability.definition_kind === "talent" ? (
                t("英雄天赋")
              ) : ability.is_passive ? (
                <AbilityTypeLabel passive>{t("被动技能")}</AbilityTypeLabel>
              ) : (
                t("主动技能")
              )}
              {mainRole && <RoleMark role={mainRole} />}
            </p>
          </div>
        </div>
        {adjustableLevel && (
          <div
            className="flex min-w-0 max-w-[55%] flex-col items-end gap-1 @max-[375px]:max-w-full"
            data-ability-level-controls
          >
            {maxLevel ? (
              <>
                <div className="flex flex-wrap justify-end gap-x-2 text-[10px] text-[var(--text-muted)]">
                  <span aria-hidden="true">{t("当前等级")}</span>
                  <span>{t("最高等级 {level}", { level: maxLevel })}</span>
                </div>
                <fieldset
                  ref={(node) => {
                    if (node) node.dataset.interactiveReady = "true";
                  }}
                  role="radiogroup"
                  aria-label={t("当前等级")}
                  className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1"
                  disabled={
                    Boolean(rule?.fixed || rule?.dependentOn) ||
                    (maxLevel === 1 && (!rule || rule.freeLevel === 1))
                  }
                >
                  {[
                    ...(rule && rule.freeLevel === 0 ? [0] : []),
                    ...Array.from(
                      { length: maxLevel },
                      (_, index) => index + 1,
                    ),
                  ].map((rank) => (
                    <label key={rank} className="relative inline-flex">
                      <input
                        type="radio"
                        name={levelGroup}
                        aria-describedby={
                          rule && !rule.fixed && !rule.dependentOn
                            ? "hero-learning"
                            : undefined
                        }
                        value={rank}
                        checked={level === rank}
                        onChange={() => selectLevel(rank)}
                        disabled={
                          rule ? requiredHeroLevel(rule, rank) > 30 : false
                        }
                        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
                      />
                      <span className="inline-flex min-h-6 min-w-6 cursor-pointer items-center justify-center rounded-sm bg-white/5 px-1.5 text-xs tabular-nums text-[var(--text-secondary)] hover:bg-white/10 peer-checked:bg-[#e4c584]/20 peer-checked:font-semibold peer-checked:text-[#f2d597] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#e4c584] peer-disabled:cursor-default peer-disabled:opacity-50">
                        {rank === 0 ? t("未学习") : rank}
                      </span>
                    </label>
                  ))}
                </fieldset>
              </>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                {t("等级上限待确认")}
              </span>
            )}
          </div>
        )}
      </div>
      <PurposeDetails
        purpose={sourceAbility.purpose}
        upgrades={upgrades}
        talents={adjustableLevel ? (heroBuild?.selectedTalents ?? []) : []}
        talentName={talentNames}
      />
      {adjustableLevel && rule && (rule.fixed || rule.dependentOn) && (
        <p
          className="mb-2 text-xs text-[var(--text-muted)]"
          data-ability-learning
        >
          {rule.dependentOn
            ? t("等级随关联技能同步。")
            : t("等级由技能解锁状态决定。")}
        </p>
      )}
      {adjustableLevel &&
        heroBuild?.appliedStats.includes(ability.internal_name) && (
          <p className="mb-2 text-xs text-[#e4c584]" data-ability-stats>
            {t("当前等级的常驻加成已计入英雄属性。")}
          </p>
        )}
      {projection.appliedTalentIds.length > 0 && (
        <p className="mb-2 text-xs text-[#e4c584]" data-applied-talents>
          <Message
            id="已计入天赋：{names}"
            values={{
              names: (
                <AbilityText text={talentNames(projection.appliedTalentIds)} />
              ),
            }}
          />
        </p>
      )}
      {projection.unresolvedTalentIds.length > 0 && (
        <p
          className="mb-2 text-xs text-[var(--text-muted)]"
          data-unresolved-talents
        >
          <Message
            id="天赋条件待解析，相关数值暂缺：{names}"
            values={{
              names: (
                <AbilityText
                  text={talentNames(projection.unresolvedTalentIds)}
                />
              ),
            }}
          />
        </p>
      )}
      {adjustableLevel && upgradeProjection.required && (
        <p
          data-upgrade-unlock
          className={`mb-2 text-xs ${upgrades[upgradeProjection.required] ? "text-[#a5d3ff]" : "text-[var(--text-muted)]"}`}
        >
          {t(
            upgrades[upgradeProjection.required]
              ? "升级已解锁此技能"
              : "配置对应神杖／魔晶后解锁此技能",
          )}
        </p>
      )}
      {adjustableLevel &&
        (["scepter", "shard"] as const)
          .filter(
            (kind) =>
              upgrades[kind] &&
              (ability[`has_${kind}_upgrade`] ||
                ability[`is_granted_by_${kind}`] ||
                upgradeProjection.applied.includes(kind)),
          )
          .map((kind) => (
            <p
              key={kind}
              data-active-upgrade={kind}
              className="mb-2 text-xs text-[#a5d3ff]"
            >
              {t(kind === "scepter" ? "神杖效果已生效" : "魔晶效果已生效")}
            </p>
          ))}
      {upgradeProjection.unresolved.length > 0 && (
        <p className="mb-2 text-xs text-[var(--text-muted)]">
          {t("部分升级存在额外条件，相关数值暂缺，请参照升级说明。")}
        </p>
      )}
      {controls}
      <dl className="mt-4 grid grid-cols-[max-content_minmax(0,1fr)] gap-2 text-xs @sm:grid-cols-[repeat(2,max-content_minmax(0,1fr))]">
        {attributes.map(([label, value, field]) => (
          <div
            key={label}
            className="col-span-2 grid grid-cols-subgrid items-start"
          >
            <dt className="flex text-[var(--text-muted)]">
              {field ? (
                <AttributeLink
                  kind="ability"
                  owner={ability.internal_name}
                  field={field}
                >
                  {label}
                </AttributeLink>
              ) : (
                label
              )}
            </dt>
            <dd className="wrap-break-word">
              {field === "AbilityUnitDamageType" ? (
                <DamageType code={ability.damage_type}>{value}</DamageType>
              ) : field === "SpellImmunityType" ? (
                <ImmunityValue
                  code={ability.spell_immunity_type}
                  label={value}
                />
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="game-description mt-5">
        <SourceText sourceLocale={ability.sourceLocales?.description}>
          {description || t("此技能暂未提供效果说明。")}
        </SourceText>
      </p>
      <dl className="skill-values mt-5">
        {basic
          .filter(
            ([, v]) =>
              numbers(v, locale) !== t("未提供") &&
              String(v)
                .split(/\s+/u)
                .some((n) => Number(n) !== 0),
          )
          .map(([label, v, field]) => (
            <div key={label} data-skill-metric={abilityMetric(field)}>
              <dt>
                <AttributeLink
                  kind="ability"
                  owner={ability.internal_name}
                  field={field}
                >
                  {label}
                </AttributeLink>
              </dt>
              <dd>
                {levelValues(numbers(v, locale), field)}
                {[
                  t("施法前摇"),
                  t("持续施法"),
                  t("持续时间"),
                  t("充能恢复时间"),
                ].includes(label)
                  ? t(" 秒")
                  : ""}
              </dd>
            </div>
          ))}
        {rows.map((v) => (
          <div
            key={v.value_key}
            data-ability-value={v.value_key}
            data-skill-metric={abilityMetric(v.value_key)}
          >
            <dt>
              <AttributeLink
                kind="ability"
                owner={ability.internal_name}
                field={v.value_key}
                labelToken={tokens[`${prefix}_${v.value_key}`.toLowerCase()]}
              >
                {v.label}
              </AttributeLink>
            </dt>
            <dd>
              {levelValues(
                tooltipValue(
                  v.formatted,
                  v,
                  tokens[`${prefix}_${v.value_key}`.toLowerCase()],
                  locale,
                ),
                v.value_key,
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-4 text-[13px]">
        {showCooldown && (
          <span data-skill-metric="cooldown">
            <AttributeLink
              kind="ability"
              owner={ability.internal_name}
              field="AbilityCooldown"
              detail={detail("AbilityCooldown", level, "")}
            >
              <Message
                id="冷却 {value0} 秒"
                values={{
                  value0: (
                    <strong>
                      {levelValues(
                        numbers(ability.cooldown, locale),
                        "AbilityCooldown",
                        undefined,
                        true,
                      )}
                    </strong>
                  ),
                }}
              />
            </AttributeLink>
          </span>
        )}
        {ability.mana_cost != null && !ability.is_passive && (
          <span className="text-[#82bbf2]">
            <AttributeLink
              kind="ability"
              owner={ability.internal_name}
              field="AbilityManaCost"
              detail={detail("AbilityManaCost", level, "")}
            >
              <Message
                id="魔法消耗 {value0}"
                values={{
                  value0: (
                    <strong>
                      {levelValues(
                        numbers(ability.mana_cost, locale),
                        "AbilityManaCost",
                        undefined,
                        true,
                      )}
                    </strong>
                  ),
                }}
              />
            </AttributeLink>
          </span>
        )}
      </div>
      <p className="mt-2 text-[11px] text-[var(--text-muted)]">
        {t("多组数值按技能等级从低到高排列。")}
      </p>
      {upgradeKinds.map((kind) => {
        const granted = upgradeProjection.required === kind;
        const modifierKey = upgradeKey(sourceAbility, kind);
        const related = ability.values.some((v) =>
          v.modifiers?.some((m) => m.key === modifierKey),
        );
        if (!related && !granted && !ability[`has_${kind}_upgrade`])
          return null;
        const text = upgradeDescription(sourceAbility, kind);
        const descriptionKey = `${kind}_description` as const;
        const preview = abilityWithTalents(
          abilityWithUpgrades(sourceAbility, { ...upgrades, [kind]: true })
            .ability,
          adjustableLevel ? (heroBuild?.selectedTalents ?? []) : [],
        ).ability;
        const previewValues = upgradeTextValues(
          sourceAbility,
          preview,
          kind,
          locale,
        );
        const parameters = ability.values.flatMap((v) => {
          if (!v.modifiers?.some((m) => m.key === modifierKey)) return [];
          const key = v.value_key.toLowerCase();
          const token = tokens[`${prefix}_${key}`];
          const label =
            valueLabel(v.value_key, token, locale, tokens) ?? valueLabels[key];
          return label ? [{ ...v, label, token }] : [];
        });
        return (
          <section
            className="aghanim mt-5"
            key={kind}
            data-upgrade-effect={kind}
          >
            <h4>
              {kind === "scepter" ? t("阿哈利姆神杖") : t("阿哈利姆魔晶")} ·{" "}
              {granted
                ? t("获得新技能")
                : ability[`has_${kind}_upgrade`]
                  ? t("技能升级")
                  : t("关联技能")}
            </h4>
            <p className="game-description mt-2">
              {text ? (
                <SourceText
                  sourceLocale={
                    ability.sourceLocales?.[
                      ability[descriptionKey] ? descriptionKey : "description"
                    ]
                  }
                >
                  {renderGameText(
                    text,
                    {
                      ...vals,
                      ...previewValues,
                    },
                    kind,
                  )}
                </SourceText>
              ) : adjustableLevel ? (
                <a
                  className="text-[#a5d3ff] hover:underline"
                  href={`#upgrade-${kind}`}
                >
                  {t("查看该英雄的升级效果")}
                </a>
              ) : ownerSlug ? (
                <Link
                  className="text-[#a5d3ff] hover:underline"
                  href={`/heroes/${ownerSlug}#upgrade-${kind}`}
                >
                  {t("查看该英雄的升级效果")}
                </Link>
              ) : (
                !parameters.length && t("该升级的效果说明暂未提供。")
              )}
            </p>
            <dl className="skill-values mt-3">
              {parameters.map((v) => (
                <div
                  key={v.value_key}
                  data-ability-value={v.value_key}
                  data-skill-metric={abilityMetric(v.value_key)}
                >
                  <dt>
                    {abilityMetric(v.value_key) ? (
                      <AttributeLink
                        kind="ability"
                        owner={ability.internal_name}
                        field={v.value_key}
                        labelToken={v.token}
                      >
                        {v.label}
                      </AttributeLink>
                    ) : (
                      v.label
                    )}
                  </dt>
                  <dd>
                    {levelValues(
                      tooltipValue(
                        previewValues[v.value_key.toLowerCase()],
                        v,
                        v.token,
                        locale,
                      ),
                      v.value_key,
                      kind,
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
      {notes.length > 0 && (
        <section className="mt-5 text-xs text-[var(--text-secondary)]">
          <h4 className="mb-2 text-[#cbb27c]">{t("机制说明")}</h4>
          <ul className="list-disc space-y-2 pl-4">
            {notes.map((note, i) => (
              <li key={i} className="whitespace-pre-line">
                {note}
              </li>
            ))}
          </ul>
        </section>
      )}
      {ability.lore && (
        <p className="mt-5 pt-4 text-xs italic leading-6 text-[var(--text-muted)]">
          <SourceText sourceLocale={ability.sourceLocales?.lore}>
            {renderGameText(ability.lore, vals)}
          </SourceText>
        </p>
      )}
    </article>
  );
}
