"use client";
import { useLocale } from "@/i18n/provider";
import { Message, useTranslations } from "@/i18n/provider";
import { memo } from "react";
import {
  displayName,
  numbers,
  relationLabel,
  enumText,
  behaviorLabels,
} from "@/presentation/dota";
import type { AbilityCardRow } from "@/server/repositories/abilities";
import { DamageType } from "./damage-type";
import { AttributeLink } from "./attribute-link";
import { AbilityTypeLabel } from "./ability-type-label";
import { AbilityIcon } from "./ability-icon";
import { AbilityHoverCard } from "./ability-hover-card";
import {
  PurposeSummary,
  StrengthValue,
  RoleMark,
  roleOf,
} from "./ability-purpose";
import type { PurposeFilter } from "@/domain/ability-purpose/filter";
function useAbilityLabels(ability: AbilityCardRow) {
  const locale = useLocale();
  const t = useTranslations();
  const name = displayName(ability.displayName, undefined, undefined, locale);
  const talentLevels = [
    ...new Set(
      ability.owners.flatMap((owner) =>
        owner.talentLevel == null ? [] : [owner.talentLevel],
      ),
    ),
  ].sort((a, b) => a - b);
  const type =
    ability.definitionKind === "talent"
      ? talentLevels.length
        ? t("{value0} 级天赋", {
            value0: talentLevels.join(" / "),
          })
        : t("天赋 · 等级待确认")
      : ability.isInnate
        ? t("先天")
        : ability.isUltimate
          ? t("终极")
          : ability.isPassive
            ? t("被动")
            : t("主动");
  const owners =
    ability.owners
      .map((owner) =>
        displayName(owner.displayName, t("英雄名称待补充"), undefined, locale),
      )
      .join(" · ") || t("通用技能");
  const skill = ability.definitionKind !== "talent" && !ability.isInnate;
  return {
    name,
    type: (
      <AbilityTypeLabel
        compact
        ultimate={skill && ability.isUltimate}
        passive={skill && ability.isPassive}
      >
        {type}
      </AbilityTypeLabel>
    ),
    owners,
    locale,
    t,
  };
}

export function AbilitySummary({
  ability,
  assetVersion,
  purposeFilter,
}: {
  ability: AbilityCardRow;
  assetVersion: string;
  purposeFilter?: PurposeFilter;
}) {
  const { name, type, owners, locale, t } = useAbilityLabels(ability);
  const behavior = behaviorLabels(ability.behavior, locale).join("、");
  const costs = !ability.isPassive && ability.definitionKind !== "talent";
  return (
    <>
      <div className="flex items-center gap-2">
        <AbilityIcon
          internalName={ability.internalName}
          name={name}
          assetVersion={assetVersion}
          compact
        />
        <div className="min-w-0">
          <p
            data-ultimate-name={
              (ability.isUltimate && !ability.isInnate) || undefined
            }
            className="text-sm font-semibold text-white"
          >
            {name}
          </p>
          <p className="mt-0.5 text-[10px] text-[#c4a16a]">
            {type} · {relationLabel(ability.catalogStatus, locale)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[#aeb9c1]">{owners}</p>
      <div className="mt-1.5 space-y-1">
        <PurposeSummary purpose={ability.purpose} filter={purposeFilter} />
        {ability.strengthRank && <StrengthValue score={ability.strengthRank} />}
      </div>
      {(behavior || ability.damageType) && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#cbd3d9]">
          {behavior}
          {ability.damageType && (
            <DamageType code={ability.damageType}>
              {ability.damageType === "DAMAGE_TYPE_NONE"
                ? enumText(ability.damageType, locale)
                : t("{value0}伤害", {
                    value0: enumText(ability.damageType, locale),
                  })}
            </DamageType>
          )}
        </p>
      )}
      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#d8dfe3]">
        {ability.description ||
          (ability.definitionKind === "talent" ? name : t("效果说明待补充"))}
      </p>
      {costs && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {ability.cooldown != null && (
            <span data-skill-metric="cooldown">
              <AttributeLink
                kind="ability"
                owner={ability.internalName}
                field="AbilityCooldown"
              >
                <Message
                  id="冷却 {value0} 秒"
                  values={{
                    value0: (
                      <strong>{numbers(ability.cooldown, locale)}</strong>
                    ),
                  }}
                />
              </AttributeLink>
            </span>
          )}
          {ability.manaCost != null && (
            <span className="text-[#82bbf2]">
              <AttributeLink
                kind="ability"
                owner={ability.internalName}
                field="AbilityManaCost"
              >
                <Message
                  id="魔耗 {value0}"
                  values={{
                    value0: (
                      <strong>{numbers(ability.manaCost, locale)}</strong>
                    ),
                  }}
                />
              </AttributeLink>
            </span>
          )}
        </div>
      )}
      {(ability.hasScepterUpgrade || ability.hasShardUpgrade) && (
        <p className="mt-2 text-[11px] text-[#c4a16a]">
          {[
            ability.hasScepterUpgrade ? t("神杖升级") : "",
            ability.hasShardUpgrade ? t("魔晶升级") : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {ability.fallbackName && (
        <p className="mt-2 text-[10px] text-[var(--status-warning)]">
          {t("暂无中文名称")}
        </p>
      )}
      <p className="mt-2 text-[10px] text-[#aeb9c1]">
        {t("点击查看完整数值与升级说明 →")}
      </p>
    </>
  );
}

export const AbilityCard = memo(function AbilityCard({
  ability,
  assetVersion,
  purposeFilter,
}: {
  ability: AbilityCardRow;
  assetVersion: string;
  purposeFilter?: PurposeFilter;
  lang: "en" | "zh-CN";
}) {
  const { name, type, owners } = useAbilityLabels(ability);
  const role = roleOf(ability.purpose);
  return (
    <AbilityHoverCard
      href={`/abilities/${ability.internalName}`}
      className="group flex h-[62px] items-center gap-2 overflow-hidden bg-[#182127]/65 px-1.5 py-0.5 hover:bg-[#25313a]"
      content={
        <AbilitySummary
          ability={ability}
          assetVersion={assetVersion}
          purposeFilter={purposeFilter}
        />
      }
    >
      <AbilityIcon
        internalName={ability.internalName}
        name={name}
        assetVersion={assetVersion}
        compact
      />
      <div className="min-w-0 flex-1">
        <h2
          data-ultimate-name={
            (ability.isUltimate && !ability.isInnate) || undefined
          }
          className="line-clamp-2 text-xs font-medium leading-[14px] text-[var(--text-primary)]"
        >
          {name}
        </h2>
        <p className="mt-px truncate text-[10px] leading-[13px] text-[var(--text-muted)]">
          <span className="text-[#b8a27e]">{type}</span> · {owners}
        </p>
        <div className="mt-px flex min-w-0 items-center gap-1 text-[10px] leading-[14px] empty:hidden">
          {ability.strengthRank ? (
            <>
              <StrengthValue score={ability.strengthRank} compact />
              {role && (
                <span className="ml-auto hidden xl:inline-flex">
                  <RoleMark role={role} />
                </span>
              )}
            </>
          ) : (
            <PurposeSummary
              purpose={ability.purpose}
              compact
              filter={purposeFilter}
            />
          )}
        </div>
      </div>
    </AbilityHoverCard>
  );
});
