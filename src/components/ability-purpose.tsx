"use client";

import { useState, type CSSProperties } from "react";
import {
  ChevronDown,
  Coins,
  Eye,
  Hand,
  ShieldPlus,
  Sparkles,
  Swords,
  UsersRound,
  Wind,
} from "lucide-react";
import { useTranslations } from "@/i18n/provider";
import { RECIPIENTS } from "@/domain/ability-purpose/model";
import type { Translator } from "@/i18n/messages";
import {
  conditionMet,
  resolveEffects,
  type AbilityPurpose,
  type ActivePurpose,
  type Requirement,
  type EffectSet,
} from "@/domain/ability-purpose/model";
import {
  PURPOSE_PATHS,
  PURPOSE_ROLES,
  PURPOSE_TAGS,
  type PurposeRole,
} from "@/domain/ability-purpose/taxonomy";
import {
  STRENGTH_METRICS,
  type StrengthRank,
} from "@/domain/ability-purpose/strength";
import {
  matchPurpose,
  type PurposeFilter,
} from "@/domain/ability-purpose/filter";
import Link from "./version-link";

const icons = {
  damage: Swords,
  disable: Hand,
  protect: ShieldPlus,
  mobility: Wind,
  intel: Eye,
  forces: UsersRound,
  empower: Sparkles,
  growth: Coins,
};

export function roleOf(purpose?: AbilityPurpose) {
  return purpose?.status === "active" || purpose?.status === "linked"
    ? purpose.main
    : undefined;
}
export function roleStyle(role?: PurposeRole): CSSProperties | undefined {
  return role
    ? ({
        "--purpose-color": PURPOSE_ROLES[role].color,
        "--purpose-tint": PURPOSE_ROLES[role].tint,
      } as CSSProperties)
    : undefined;
}
export function RoleMark({ role }: { role: PurposeRole }) {
  const t = useTranslations();
  const Icon = icons[role];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 font-medium tracking-normal"
      style={{ color: PURPOSE_ROLES[role].color }}
      data-purpose-role={role}
    >
      <Icon aria-hidden className="size-[1.1em]" />
      {t(PURPOSE_ROLES[role].label)}
    </span>
  );
}
const recipient = { ...RECIPIENTS, enemy: "敌方单位" } as const;
const phase = {
  hit: "命中",
  activation: "触发",
  attack: "攻击",
  impact: "碰撞或落地",
  expiry: "结束",
  channel: "持续施法",
} as const;

function requirementLabel(
  key: Requirement,
  t: Translator,
  purpose?: ActivePurpose,
) {
  if (key === "scepter") return t("神杖");
  if (key === "shard") return t("魔晶");
  if (key.startsWith("facet:"))
    return t(purpose?.facetNames?.[key.slice(6)] ?? "命石");
  const level = purpose?.branches?.find((branch) =>
    branch.requires?.includes(key),
  )?.talentLevel;
  return level ? t("{value0} 级天赋", { value0: level }) : t("天赋");
}
const states = {
  talent: "天赋修正",
  retired: "本版不可用",
  unverified: "作用待核",
  slot: "动态槽位",
  external: "非独立技能",
  linked: "附属操作",
} as const;

export function purposeLabel(
  purpose: AbilityPurpose | undefined,
  t: Translator,
) {
  return !purpose
    ? t("作用待核")
    : purpose.status === "active"
      ? t(PURPOSE_ROLES[purpose.main].label)
      : t(states[purpose.status]);
}

function describe(effects: EffectSet, t: Translator) {
  return [
    ...(effects.buildings ?? []).map((path) => t(PURPOSE_PATHS[path])),
    ...effects.tags
      .filter((tag) => tag !== "building" || !effects.buildings?.length)
      .map((tag) => t(PURPOSE_TAGS[tag].label)),
    ...(effects.wave ? [t(PURPOSE_PATHS.lane)] : []),
  ];
}

export function PurposeSummary({
  purpose,
  filter,
  compact = false,
}: {
  purpose?: AbilityPurpose;
  filter?: PurposeFilter;
  compact?: boolean;
}) {
  const t = useTranslations();
  if (!purpose)
    return compact ? null : (
      <span className="text-[var(--text-muted)]">{t("作用待核")}</span>
    );
  const role = roleOf(purpose);
  const match = filter ? matchPurpose(purpose, filter) : null;
  const via =
    match?.via ?? (purpose.status === "active" ? purpose.requires : undefined);
  const labels: string[] = [];
  if (via?.length)
    labels.push(
      t("需{condition}", {
        condition: via
          .map((key) =>
            requirementLabel(
              key,
              t,
              purpose.status === "active" ? purpose : undefined,
            ),
          )
          .join(" + "),
      }),
    );
  if (purpose.status !== "active") {
    if (!compact || purpose.status !== "talent")
      labels.push(t(states[purpose.status]));
    if (purpose.status === "talent" && !compact)
      labels.push(...describe(purpose, t));
  } else {
    if (purpose.carrier === "bear") labels.push(t("熊灵施放"));
    for (const path of match?.paths ?? []) {
      if (path !== "siege") labels.push(t(PURPOSE_PATHS[path]));
      else {
        const effective = resolveEffects(purpose, new Set(match?.via));
        for (const building of effective?.buildings ?? [])
          labels.push(t(PURPOSE_PATHS[building]));
      }
    }
    for (const tag of match?.tags ?? [])
      labels.push(t(PURPOSE_TAGS[tag].label));
    if (match?.event)
      labels.push(
        t(recipient[match.event.target]),
        t(phase[match.event.phase]),
      );
    labels.push(...describe(match?.event ?? purpose, t));
  }
  const unique = [...new Set(labels)];
  if (!role && !unique.length) return null;
  return (
    <span
      className={
        compact
          ? "flex min-w-0 items-center gap-1 text-[10px] leading-[13px]"
          : "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4"
      }
    >
      {role && <RoleMark role={role} />}
      <span className={compact ? "truncate text-[#b4c3cc]" : "text-[#c1cdd4]"}>
        {unique.slice(0, compact ? 2 : 4).join(" · ")}
      </span>
    </span>
  );
}

export function StrengthValue({
  score,
  compact = false,
}: {
  score: StrengthRank;
  compact?: boolean;
}) {
  const t = useTranslations();
  const metric = STRENGTH_METRICS[score.metric];
  const unit = metric.unit === "%" ? "%" : " " + t(metric.unit);
  const value = Number(
    score.value.toFixed(score.metric === "stunCooldown" ? 1 : 2),
  );
  const formula =
    score.divisor !== undefined
      ? `${score.base} × 100 / ${score.divisor}`
      : score.buildingPct !== undefined
        ? `${score.base} × ${score.buildingPct}%`
        : "";
  return (
    <span
      data-strength-rank={score.rank}
      className="inline-flex min-w-0 flex-col gap-0.5 text-[11px] leading-[14px] tabular-nums"
    >
      <span className="whitespace-nowrap">
        <strong className="mr-1.5 text-[#e4c584]">#{score.rank}</strong>
        <strong className="text-white">
          {value}
          {unit}
        </strong>
      </span>
      {!compact && (
        <span className="text-[var(--text-secondary)]">
          {t("{level} 级", { level: score.level })} · {t(score.hit)}
          {formula && (
            <span className="block text-[var(--text-muted)]">{formula}</span>
          )}
        </span>
      )}
    </span>
  );
}

export function PurposeDetails({
  purpose,
  upgrades,
  talents,
  talentName,
}: {
  purpose?: AbilityPurpose;
  upgrades: { shard: boolean; scepter: boolean };
  talents: readonly string[];
  talentName: (keys: string[]) => string;
}) {
  const t = useTranslations();
  const [facet, setFacet] = useState("");
  if (!purpose) return null;
  if (purpose.status !== "active") {
    return (
      <p
        data-purpose-status={purpose.status}
        className="text-xs text-[var(--text-secondary)]"
      >
        {t(states[purpose.status])}
        {purpose.status === "linked" && (
          <Link
            className="ml-2 underline"
            href={`/abilities/${purpose.parent}`}
          >
            {t("查看主技能")}
          </Link>
        )}
        {purpose.status === "talent" &&
          " · " + describe(purpose, t).join(" · ")}
        {purpose.status === "retired" && (
          <>
            {" "}
            · {t(purpose.note)}
            {purpose.replacement && (
              <Link
                className="ml-2 underline"
                href={`/abilities/${purpose.replacement}`}
              >
                {t("查看本版技能")}
              </Link>
            )}
          </>
        )}
        {purpose.status === "unverified" &&
          " · " + t("说明或获得依据不足，暂不参与作用筛选和排名。")}
      </p>
    );
  }
  const active = new Set<Requirement>(
    talents.map((key): Requirement => `talent:${key}`),
  );
  const choice = purpose.facets?.includes(facet) ? facet : "";
  if (choice) active.add(`facet:${choice}`);
  if (upgrades.scepter) active.add("scepter");
  if (upgrades.shard) active.add("shard");
  const current = resolveEffects(purpose, active);
  const effects = current ?? purpose;
  const main = PURPOSE_ROLES[purpose.main];
  const chosen = [
    ...new Set([
      ...effects.tags.filter((tag) => PURPOSE_TAGS[tag].role),
      ...effects.tags.filter(
        (tag) => tag === "channel" || tag === "trigger" || tag === "zone",
      ),
      ...effects.tags.filter((tag) => tag !== "building"),
    ]),
  ].slice(0, 2);
  const seen =
    purpose.branches?.filter(
      (branch) => !!current && conditionMet(branch, active),
    ) ?? [];
  const requires = (purpose.requires ?? []).map((key) =>
    requirementLabel(key, t, purpose),
  );
  const hints = [
    ...(requires.length
      ? [
          t(current ? "已解锁 · {condition}" : "需{condition}", {
            condition: requires.join(" + "),
          }),
        ]
      : []),
    ...(purpose.carrier === "bear" ? [t("熊灵施放")] : []),
    ...chosen.map((tag) => t(PURPOSE_TAGS[tag].label)),
    ...(effects.buildings ?? [])
      .slice(0, 1)
      .map((path) => t(PURPOSE_PATHS[path])),
  ];
  return (
    <details
      className="purpose-details group/ability text-xs leading-relaxed text-[#cbd6dc]"
      data-purpose-details
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-[#e4c584]">
        {hints.map((label) => (
          <span key={label} className="rounded-sm bg-black/20 px-1.5 py-0.5">
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-0.5 text-[11px] text-[var(--purpose-color)]">
          {t("作用详情")}
          <ChevronDown
            aria-hidden
            className="size-3 transition-transform group-open/ability:rotate-180"
          />
        </span>
      </summary>
      <div className="mt-2 space-y-1.5 border-l border-white/15 pl-2.5">
        <p className="font-medium text-[var(--purpose-color)]">
          {t(main.path)}
        </p>
        {!!purpose.facets?.length && (
          <label className="flex items-center gap-2">
            {t("命石")}
            <select
              value={choice}
              className="min-w-0 bg-[#1c232a]"
              onChange={(event) => setFacet(event.target.value)}
            >
              <option value="">{t("选择命石预览")}</option>
              {purpose.facets.map((key) => (
                <option key={key} value={key}>
                  {requirementLabel(`facet:${key}`, t, purpose)}
                </option>
              ))}
            </select>
          </label>
        )}
        <p>{describe(effects, t).join(" · ")}</p>
        {purpose.note && <p>{t(purpose.note)}</p>}
        {purpose.needs && (
          <Link
            href={`/abilities/${purpose.needs}`}
            className="inline-block text-[#ebd39d] underline"
          >
            {t("查看前置技能")}
          </Link>
        )}
        {purpose.branches?.map((branch, index) => (
          <div
            key={index}
            data-purpose-active={seen.includes(branch)}
            className="text-[#aabcc9] data-[purpose-active=true]:text-[#ace4d1]"
          >
            <strong>
              {seen.includes(branch) ? t("已生效") : t("条件效果")}
            </strong>
            {branch.requires?.map((key) =>
              key.startsWith("talent:") ? (
                <Link
                  className="underline"
                  key={key}
                  href={`/abilities/${key.slice(7)}`}
                >
                  {" "}
                  · {requirementLabel(key, t, purpose)}{" "}
                  {talentName([key.slice(7)])}
                </Link>
              ) : (
                <span key={key}> · {requirementLabel(key, t, purpose)}</span>
              ),
            )}
            {branch.excludes?.map((key) => (
              <span key={key}>
                {" "}
                ·{" "}
                {t("排除{condition}", {
                  condition: requirementLabel(key, t, purpose),
                })}
              </span>
            ))}
            {branch.target && <span> · {t(recipient[branch.target])}</span>}
            <span> · {describe(branch, t).join(" · ")}</span>
            {!!branch.remove?.length && (
              <span>
                {" "}
                ·{" "}
                {t("移除{label}", {
                  label: describe({ tags: branch.remove }, t).join(" · "),
                })}
              </span>
            )}
            {branch.note && <p>{t(branch.note)}</p>}
          </div>
        ))}
        {!!purpose.events?.length && (
          <div
            className="space-y-1 border-t border-white/10 pt-1.5"
            data-cast-events
          >
            <p className="text-[11px] text-[var(--text-muted)]">
              {t("同一目标、同一阶段的效果")}
            </p>
            {purpose.events.map((event, index) => (
              <p key={index} className="text-[11px]">
                <span className="text-[#e3c999]">
                  {t(recipient[event.target])} · {t(phase[event.phase])}
                </span>
                {event.requires?.map((key) => (
                  <span key={key}> · {requirementLabel(key, t, purpose)}</span>
                ))}
                {event.excludes?.map((key) => (
                  <span key={key}>
                    {" "}
                    ·{" "}
                    {t("排除{condition}", {
                      condition: requirementLabel(key, t, purpose),
                    })}
                  </span>
                ))}
                <span className="ml-2 text-[#bed0dc]">
                  {describe(event, t).join(" · ")}
                </span>
              </p>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
