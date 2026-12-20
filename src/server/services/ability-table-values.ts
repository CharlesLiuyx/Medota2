import {
  scenarioCostOwners,
  scenarioUnitOwners,
} from "./ability-scenarios/source";
import { isCalculatedColumn } from "@/domain/ability-purpose/ratings";
import {
  addAbilityRatings,
  type RatingContext,
  type SourceFields,
} from "./ability-table-ratings";
import {
  descriptionParameters,
  controlDurations,
  labels,
  damageFactors,
} from "./ability-table-parameters";
import type { AttributeEntry, AttributeRelation } from "@/domain/attributes";
import type {
  AbilityPurpose,
  ActivePurpose,
} from "@/domain/ability-purpose/model";
import {
  PURPOSE_TAGS,
  ROLE_KEYS,
  type PurposeRole,
} from "@/domain/ability-purpose/taxonomy";
import { translate } from "@/i18n/messages";
import { catalogNumericValue } from "@/presentation/catalog-table";
import type { CatalogAttributeValues } from "@/presentation/catalog-table-columns";
import {
  ABILITY_STAT_LABELS,
  abilityComparisonColumns,
  isAbilityStat,
  roleColumns,
  statKey,
  type AbilityStat,
  type AbilityStatPart,
} from "@/presentation/ability-table-columns";

const byLabel = new Map<string, AbilityStat[]>();
for (const [stat, names] of Object.entries(labels)) {
  for (const name of names)
    byLabel.set(name, [...(byLabel.get(name) ?? []), stat as AbilityStat]);
}
const roleForStat = new Map<AbilityStat, PurposeRole>();
for (const role of ROLE_KEYS) {
  for (const key of roleColumns[role])
    if (isAbilityStat(key) && !["duration", "radius"].includes(key))
      roleForStat.set(key, role);
}
const growthFields = new Set([
  "reward_damage",
  "armor_per_stack",
  "damage_per_kill",
  "hp_per_kill",
  "mana_per_kill",
  "spell_amp_per_stack",
  "necromastery_damage_per_soul",
  "necromastery_max_souls",
  "agility_gain_tooltip",
  "strength_gain_tooltip",
  "intelligence_gain_tooltip",
  "max_terrors",
]);
const controls = ["stun", "root", "silence"] as const;
const checked = [...controls, "heal", "damage"] as const;

type Parts = Map<AbilityStat, AbilityStatPart[]>;
function collect(parts: Parts, purpose: ActivePurpose, row: AttributeRelation) {
  const { field, labelZh: zh, labelEn: en, attributeId, value } = row;
  const topLevel = field === "AbilityDamage" || field === "AbilityDuration";
  const blink = field === "AbilityCastRange" && purpose.tags.includes("blink");
  const ownerField = `${row.owner}.${field}`;
  const caption = row.inAbilityDescription
    ? descriptionParameters[ownerField]
    : undefined;
  const mapped = controlDurations[ownerField];
  const control = mapped && purpose.tags.includes(mapped) ? mapped : undefined;
  const candidates = byLabel.get(zh);
  const growth = growthFields.has(field);
  const reviewed = checked.filter(
    (stat) => purpose.strength?.[stat]?.field === field,
  );
  if (
    !caption &&
    !control &&
    !candidates &&
    !topLevel &&
    !growth &&
    !reviewed.length &&
    !blink
  )
    return;
  const numbers = catalogNumericValue(value);
  if (!Array.isArray(numbers)) return;
  // Inherited AbilityDamage/AbilityDuration default to all zero, even for
  // unrelated abilities. Named parameters (including real zeroes) are distinct.
  if ((topLevel || blink) && numbers.every((n) => n === 0) && !reviewed.length)
    return;
  const percent = row.displayPercent || value.includes("%");
  const put = (stat: AbilityStat) => {
    const role = roleForStat.get(stat);
    if (
      role &&
      purpose.main !== role &&
      !purpose.tags.some((t) => PURPOSE_TAGS[t].role === role)
    )
      return;
    if (
      stat === "distance" &&
      !purpose.tags.some((t) =>
        ["jump", "move", "dash", "blink", "teleport", "relocate"].includes(t),
      )
    )
      return;
    const items = parts.get(stat) ?? [];
    if (
      items.some(
        (item) => item.attributeId === attributeId && item.field === field,
      )
    )
      return;
    const controlLabel =
      stat === "stun" || stat === "root" || stat === "silence";
    const title =
      caption?.[0] === stat
        ? caption[1]
        : blink
          ? "施法距离"
          : topLevel ||
              (controlLabel && zh === "持续时间") ||
              zh === "未命名参数"
            ? ABILITY_STAT_LABELS[stat]
            : undefined;
    items.push({
      attributeId,
      field,
      zh: title ?? zh,
      en: title ? translate("en", title) : en,
      value: row.displayPercent && !value.includes("%") ? value + "%" : value,
    });
    parts.set(stat, items);
  };
  for (const stat of reviewed) put(stat);
  if (
    zh === "攻击力加成" &&
    !percent &&
    (purpose.tags.includes("onHit") || purpose.tags.includes("strike"))
  )
    put("damage");
  if (control) put(control);
  if (topLevel) {
    if (field === "AbilityDamage") put("damage");
    else if (!control && !reviewed.length) put("duration");
    return;
  }
  if (caption) put(caption[0]);
  if (growth) put("growth");
  if (blink) put("primary");
  for (const stat of candidates ?? []) {
    // The same caption identifies Plague Wards' HP and Serpent Wards'
    // internal health in 7.41. The latter has a separate hits-to-destroy field.
    if (
      stat === "unitHealth" &&
      zh === "守卫生命值" &&
      row.owner !== "venomancer_plague_ward"
    )
      continue;
    if ((stat === "damage" || stat === "dps") && percent) {
      put("scaling");
      continue;
    }
    // Coefficients also occur as an absolute amount per point of a base stat.
    if (stat === "scaling" && !percent && !damageFactors.includes(zh)) continue;
    if (
      stat === "duration" &&
      (control ||
        caption?.[0] === "concealment" ||
        controls.some((key) => purpose.strength?.[key]?.field === field))
    )
      continue;
    if (
      (stat === "stun" || stat === "root" || stat === "silence") &&
      !purpose.tags.includes(stat)
    )
      continue;
    put(stat);
  }
}

function finalize(parts: Parts, purpose: ActivePurpose) {
  for (const [stat, items] of parts) {
    const order = labels[stat] ?? [];
    const rank = (part: AbilityStatPart) => {
      if (
        checked.some(
          (key) =>
            key === stat && purpose.strength?.[key]?.field === part.field,
        )
      )
        return -1;
      const index = order.indexOf(part.zh);
      return index < 0 ? order.length : index;
    };
    items.sort(
      (a, b) => rank(a) - rank(b) || a.field.localeCompare(b.field, "en"),
    );
  }
  const control = [...controls, "control"] as const;
  // A reviewed root can also have the general label "控制持续时间".
  const times = new Map<string, AbilityStatPart>();
  for (const stat of control)
    for (const part of parts.get(stat) ?? []) times.set(part.field, part);
  if (times.size) parts.set("control", [...times.values()]);
  const primary = [...roleColumns[purpose.main], "duration", "radius"]
    .filter(isAbilityStat)
    .map((stat) => parts.get(stat))
    .find((items) => items?.length);
  if (primary && !parts.has("primary")) parts.set("primary", [primary[0]]);
}

/** Only selected comparisons cross the wire. Every value retains its own
 * owner-specific attribute and field, including multi-stage effects. */
export function addAbilityTableValues(
  entries: readonly AttributeEntry[],
  purposes: ReadonlyMap<string, AbilityPurpose>,
  selected: ReadonlySet<string>,
  values: CatalogAttributeValues["values"],
  context?: RatingContext,
) {
  const sources =
    context && [...selected].some(isCalculatedColumn)
      ? new Map<string, SourceFields>()
      : undefined;
  if (
    !sources &&
    !abilityComparisonColumns.some((column) => selected.has(column.key))
  )
    return;
  const grouped = new Map<string, Parts>();
  for (const entry of entries)
    for (const row of entry.relations) {
      if (row.kind !== "ability") continue;
      const purpose = purposes.get(row.owner);
      if (
        sources &&
        (purpose?.status === "active" ||
          (context?.benchmark &&
            (scenarioUnitOwners.has(row.owner) ||
              scenarioCostOwners.has(row.owner))))
      ) {
        let fields = sources.get(row.owner);
        if (!fields) sources.set(row.owner, (fields = new Map()));
        // Ambiguous same-owner fields must not silently override one another.
        fields.set(row.field, fields.has(row.field) ? null : row);
      }
      if (purpose?.status !== "active") continue;
      let parts = grouped.get(row.owner);
      if (!parts) grouped.set(row.owner, (parts = new Map()));
      collect(parts, purpose, row);
    }
  for (const [owner, parts] of grouped) {
    const purpose = purposes.get(owner);
    if (purpose?.status !== "active") continue;
    finalize(parts, purpose);
    for (const [stat, items] of parts) {
      const key = statKey(stat);
      if (selected.has(key))
        (values[owner] ??= Object.create(null))[key] = { parts: items };
    }
  }
  if (sources && context)
    addAbilityRatings(sources, grouped, purposes, context, selected, values);
}
