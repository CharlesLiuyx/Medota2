import {
  arrayContentBytes,
  attributeEntryBytes,
} from "@/server/services/projection-size";
import { catalogAttributeEntries } from "@/server/services/attribute-catalog";
import { abilityMaxLevel } from "@/presentation/ability-levels";
import { enumAttributeFields } from "@/domain/attribute-enums";
import {
  attributeFieldLabel,
  attributeFieldLabelProvenance,
} from "@/domain/attribute-field-labels";
import {
  attributeParameterLabel,
  attributeParameterProvenance,
  unresolvedAttributeParameter,
} from "@/domain/attribute-parameter-labels";
import "server-only";
import { setImmediate as yieldToRequests } from "node:timers/promises";
import { sourceFileRecord } from "@/server/services/source-file-records";
import { ResourceCache } from "@/lib/resource-cache";
import { verifiedResourceScope } from "@/server/services/resource-scope";
import { pinnedVpkRoots } from "@/importers/dota-vpk/source-roots";
import { cache } from "react";
import { getWebDatabase } from "@/server/db/client";
import { getCatalogMeta, type ActiveDatasetMeta } from "./heroes";
import { readItemSnapshot } from "./items";
import { readUnitSnapshot } from "./units";
import { getGameLocalization } from "@/server/services/game-localization";
import {
  attributeId,
  HERO_ATTRIBUTE_FIELDS,
  type AttributeRelation,
} from "@/domain/attributes";
import { UNIT_STATS } from "@/domain/units";
import {
  gameText,
  isPercentageValue,
  numbers,
  textValues,
  valueLabel,
  effectiveAbility,
  type TooltipAbility,
} from "@/presentation/dota";
import { pinyin } from "pinyin-pro";
import {
  numericAttributeFields,
  resolvedUnitAttributeFields,
} from "@/domain/attribute-fields";

type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;
function createSnapshotCache() {
  return new ResourceCache<{ snapshot: Snapshot; bytes: number }>({
    sizeOf: ({ bytes }) => bytes,
    entries: 2,
    // The reviewed complete 7.41f projection is ~70 MiB when serialized (shared
    // descriptions appear in many relations). Keep both reviewed versions in budget.
    bytes: 160 * 1024 * 1024,
  });
}

// Next compiles the page and the cursor API into separate module graphs.
// A deployed process must share one budget and one in-flight build across
// both. Keep the development cache scoped to the module for hot reloading.
const runtime = globalThis as typeof globalThis & {
  medota2AttributeSnapshots?: ReturnType<typeof createSnapshotCache>;
};
const snapshots =
  process.env.NODE_ENV === "production"
    ? (runtime.medota2AttributeSnapshots ??= createSnapshotCache())
    : createSnapshotCache();

export const getAttributeOverview = cache(async (dataset?: string) => {
  const meta = await getCatalogMeta(dataset);
  if (!meta) return { meta: null, snapshot: null };
  return { meta, snapshot: await readAttributeSnapshot(meta) };
});

type AttributeSource = Pick<
  ActiveDatasetMeta,
  | "datasetVersionId"
  | "sourceCommit"
  | "clientVersion"
  | "sourceRepository"
  | "importerVersion"
  | "schemaVersion"
>;

export async function readAttributeSnapshot(meta: AttributeSource) {
  const key = JSON.stringify([
    await verifiedResourceScope(),
    meta.datasetVersionId,
    meta.sourceCommit,
    await sourceFileRecord(meta.datasetVersionId, "steam.inf"),
    meta.importerVersion,
    meta.schemaVersion,
    pinnedVpkRoots(meta.sourceCommit),
    "attributes/5",
  ]);
  const { snapshot } = await snapshots.get(key, async () => {
    const snapshot = await buildSnapshot(meta);
    return { snapshot, bytes: await snapshotBytes(snapshot) };
  });
  if (snapshot.missing.length) snapshots.delete(key);
  return snapshot;
}
// Account for the complete JSON without allocating a second copy of the
// entire projection or monopolising the event loop for a single stringify.
async function snapshotBytes(snapshot: Snapshot) {
  let bytes = Buffer.byteLength(
    JSON.stringify({ ...snapshot, entries: [], summaries: [] }),
  );
  bytes += await attributeEntryBytes(snapshot.entries);
  bytes += await arrayContentBytes(snapshot.summaries);
  return bytes;
}

async function buildSnapshot(meta: AttributeSource) {
  const db = await getWebDatabase();
  const [items, units, zh, en, heroes, abilities] = await Promise.all([
    readItemSnapshot(meta),
    readUnitSnapshot(meta),
    getGameLocalization(meta.datasetVersionId, meta.sourceCommit, "zh-CN"),
    getGameLocalization(meta.datasetVersionId, meta.sourceCommit, "en"),
    db.query<Record<string, unknown>>(
      `SELECT h.*, sr.source_path, sr.source_line, sr.resolved_definition AS source_definition, z.display_name AS zh, e.display_name AS en FROM heroes h LEFT JOIN entity_source_records sr ON sr.dataset_version_id=h.dataset_version_id AND sr.entity_type='hero' AND sr.entity_key=h.internal_name AND sr.occurrence_ordinal=0 LEFT JOIN hero_localizations z ON z.dataset_version_id=h.dataset_version_id AND z.hero_id=h.hero_id AND z.locale='zh-CN' LEFT JOIN hero_localizations e ON e.dataset_version_id=h.dataset_version_id AND e.hero_id=h.hero_id AND e.locale='en' WHERE h.dataset_version_id=$1 ORDER BY h.internal_name`,
      [meta.datasetVersionId],
    ),
    db.query<
      TooltipAbility & {
        zh: string;
        en: string;
        description_zh: string;
        description_en: string;
        source_path: string;
        source_line: number;
      }
    >(
      `SELECT a.*, z.display_name AS zh, e.display_name AS en, z.description AS description_zh, e.description AS description_en,
      s.source_path, s.source_line, s.resolved_definition AS source_definition,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('value_key',v.value_key,'scalar_value',v.scalar_value,'level_values',v.level_values,'modifiers',v.modifiers) ORDER BY v.ordinal) FROM ability_values v WHERE v.dataset_version_id=a.dataset_version_id AND v.ability_internal_name=a.internal_name),'[]'::jsonb) AS values
      FROM abilities a LEFT JOIN ability_localizations z ON z.dataset_version_id=a.dataset_version_id AND z.ability_internal_name=a.internal_name AND z.locale='zh-CN' LEFT JOIN ability_localizations e ON e.dataset_version_id=a.dataset_version_id AND e.ability_internal_name=a.internal_name AND e.locale='en'
      LEFT JOIN LATERAL (SELECT source_path,source_line,resolved_definition FROM entity_source_records WHERE dataset_version_id=a.dataset_version_id AND entity_type='ability' AND entity_key=a.internal_name ORDER BY occurrence_ordinal DESC LIMIT 1) s ON true WHERE a.dataset_version_id=$1 ORDER BY a.internal_name`,
      [meta.datasetVersionId],
    ),
  ]);
  const relations: AttributeRelation[] = [];
  for (const item of items?.items ?? [])
    for (const stat of item.stats)
      relations.push({
        attributeId: attributeId(
          "item",
          item.internalName,
          stat.key,
          stat.labelToken,
        ),
        kind: "item",
        owner: item.internalName,
        href: `/items/${item.internalName}`,
        zh: item.zhName,
        en: item.enName,
        field: stat.key,
        labelZh: stat.zh,
        labelEn: stat.en,
        labelNote: stat.labelNote,
        value: stat.value,
        descriptionZh: item.descriptions.zh,
        descriptionEn: item.descriptions.en,
        sourcePath: "scripts/npc/items.txt",
        sourceLine: stat.sourceLine,
        modifiers: stat.modifiers,
      });
  for (const unit of units?.units ?? [])
    for (const [field, value] of Object.entries(unit.stats))
      if (value !== null)
        relations.push({
          attributeId: attributeId("unit", unit.internalName, field),
          kind: "unit",
          owner: unit.internalName,
          href: `/units/${unit.internalName}`,
          zh: unit.zhName,
          en: unit.enName,
          field,
          labelZh: UNIT_STATS[field as keyof typeof UNIT_STATS] ?? field,
          labelEn: field,
          value,
          descriptionZh: "",
          descriptionEn: "",
          sourcePath: "scripts/npc/npc_units.txt",
        });
  for (const hero of heroes.rows)
    for (const field of Object.keys(HERO_ATTRIBUTE_FIELDS))
      if (hero[field] !== null && hero[field] !== undefined)
        relations.push({
          attributeId: attributeId("hero", String(hero.internal_name), field),
          kind: "hero",
          owner: String(hero.internal_name),
          href: `/heroes/${hero.slug}`,
          zh: String(hero.zh ?? hero.en ?? "名称待补充"),
          en: String(hero.en ?? hero.zh ?? "Name unavailable"),
          field,
          labelZh: field,
          labelEn: field,
          value: String(hero[field]),
          descriptionZh: "",
          descriptionEn: "",
          sourcePath: String(hero.source_path || "scripts/npc/npc_heroes.txt"),
          sourceLine: hero.source_line ? Number(hero.source_line) : undefined,
        });
  // A different page can be loading while the supplemental relations are
  // being built. Keep database and file callbacks moving between small batches.
  const abilityLevels: Record<string, number> = Object.create(null);
  for (const [index, raw] of abilities.rows.entries()) {
    if (index % 8 === 0) await yieldToRequests();
    const ability = effectiveAbility(raw),
      owner = ability.internal_name,
      token = `dota_tooltip_ability_${owner}`;
    // Some ordinary skills inherit a five-element cast point and some
    // ultimates a four-element default. Use the same upper bound as the
    // reviewed strength inputs, while retaining explicit and one-level spells.
    const cap = Number(raw.max_level) || (raw.is_ultimate ? 3 : 4);
    abilityLevels[owner] = Math.min(abilityMaxLevel(raw) ?? 1, cap);
    const values = [...ability.values];
    for (const [field, key] of Object.entries({
      cooldown: "AbilityCooldown",
      mana_cost: "AbilityManaCost",
      cast_range: "AbilityCastRange",
      cast_point: "AbilityCastPoint",
      channel_time: "AbilityChannelTime",
      damage: "AbilityDamage",
      duration: "AbilityDuration",
      health_cost: "AbilityHealthCost",
      charges: "AbilityCharges",
      charge_restore_time: "AbilityChargeRestoreTime",
    })) {
      if (
        ability[field] != null &&
        !values.some((v) => v.value_key.toLowerCase() === key.toLowerCase())
      )
        values.push({
          value_key: key,
          scalar_value: String(ability[field]),
          level_values: [],
          modifiers: [],
        });
    }
    const sourceText =
      zh[`${token}_description`] || ability.description_zh || "";
    const descriptionZh = gameText(
      sourceText,
      textValues(ability.values, ability, "zh-CN"),
      "zh-CN",
    );
    const descriptionEn = gameText(
      en[`${token}_description`] || ability.description_en,
      textValues(ability.values, ability, "en"),
      "en",
    );
    for (const value of values) {
      const valueToken = `${token}_${value.value_key}`.toLowerCase();
      const placeholder = `%${value.value_key}%`;
      const supplement = attributeParameterLabel(
        meta.sourceCommit,
        owner,
        value.value_key,
      );
      const review =
        supplement ??
        unresolvedAttributeParameter(meta.sourceCommit, owner, value.value_key);
      relations.push({
        attributeId: attributeId(
          "ability",
          owner,
          value.value_key,
          zh[valueToken] || en[valueToken],
        ),
        kind: "ability",
        owner,
        href: `/abilities/${owner}`,
        zh: zh[token] || ability.zh || ability.en || "名称待补充",
        en: en[token] || ability.en || ability.zh || "Name unavailable",
        field: value.value_key,
        labelZh:
          valueLabel(value.value_key, zh[valueToken], "zh-CN", zh) ||
          supplement?.zh ||
          "未命名参数",
        labelEn:
          valueLabel(value.value_key, en[valueToken], "en", en) ||
          supplement?.en ||
          "Unnamed parameter",
        labelNote: review?.note,
        ...(sourceText.includes(placeholder)
          ? { inAbilityDescription: true as const }
          : {}),
        ...(isPercentageValue(value, zh[valueToken] ?? en[valueToken]) ||
        sourceText.includes(placeholder + "%%")
          ? { displayPercent: true as const }
          : {}),
        value: numbers(
          value.level_values.length ? value.level_values : value.scalar_value,
        ),
        descriptionZh,
        descriptionEn,
        sourcePath:
          review?.definition.sourcePath ||
          ability.source_path ||
          "scripts/npc/npc_abilities.txt",
        sourceLine: review?.definition.line || ability.source_line,
        modifiers: value.modifiers,
      });
    }
  }
  const ownerRelations = new Map<string, AttributeRelation[]>();
  for (const relation of relations) {
    const key = `${relation.kind}:${relation.owner}`;
    const rows = ownerRelations.get(key) ?? [];
    rows.push(relation);
    ownerRelations.set(key, rows);
  }
  const addSourceFields = (
    kind: AttributeRelation["kind"],
    owner: string,
    href: string,
    nameZh: string,
    nameEn: string,
    source: unknown,
    sourcePath: string,
    descriptionZh = "",
    descriptionEn = "",
  ) => {
    const existing = ownerRelations.get(`${kind}:${owner}`) ?? [];
    const seen = new Set(existing.map((r) => r.field.toLowerCase()));
    for (const field of [
      ...numericAttributeFields(source),
      ...enumAttributeFields(source),
    ]) {
      const id = attributeId(kind, owner, field.key);
      // Normalized hero columns already preserve the corresponding source values.
      if (
        seen.has(field.key.toLowerCase()) ||
        (kind === "hero" &&
          !id.includes("~") &&
          existing.some(
            (r) => r.attributeId === id && r.value === numbers(field.value),
          ))
      )
        continue;
      seen.add(field.key.toLowerCase());
      relations.push({
        attributeId: id,
        valueType:
          "excluded" in field
            ? "number"
            : field.value.includes("|")
              ? "flags"
              : "enum",
        kind,
        owner,
        href,
        zh: nameZh,
        en: nameEn,
        field: field.key,
        labelZh: field.key,
        labelEn: field.key,
        value: "excluded" in field ? numbers(field.value) : field.value,
        descriptionZh,
        descriptionEn,
        sourcePath,
        sourceLine: field.line,
      });
    }
  };
  for (const [index, hero] of heroes.rows.entries()) {
    if (index % 8 === 0) await yieldToRequests();
    addSourceFields(
      "hero",
      String(hero.internal_name),
      `/heroes/${hero.slug}`,
      String(hero.zh ?? hero.en ?? "名称待补充"),
      String(hero.en ?? hero.zh ?? "Name unavailable"),
      hero.source_definition,
      String(hero.source_path || "scripts/npc/npc_heroes.txt"),
    );
  }
  if (units) {
    const resolved = resolvedUnitAttributeFields(units.raw);
    for (const [index, unit] of units.units.entries()) {
      if (index % 8 === 0) await yieldToRequests();
      addSourceFields(
        "unit",
        unit.internalName,
        `/units/${unit.internalName}`,
        unit.zhName,
        unit.enName,
        resolved.get(unit.internalName),
        "scripts/npc/npc_units.txt",
      );
    }
  }
  for (const [index, item] of (items?.items ?? []).entries()) {
    if (index % 8 === 0) await yieldToRequests();
    addSourceFields(
      "item",
      item.internalName,
      `/items/${item.internalName}`,
      item.zhName,
      item.enName,
      items?.raw.entries.find((e) => e.key === item.internalName)?.value,
      "scripts/npc/items.txt",
      item.descriptions.zh,
      item.descriptions.en,
    );
  }
  for (const [index, ability] of abilities.rows.entries()) {
    if (index % 8 === 0) await yieldToRequests();
    addSourceFields(
      "ability",
      ability.internal_name,
      `/abilities/${ability.internal_name}`,
      zh[`dota_tooltip_ability_${ability.internal_name}`] ||
        ability.zh ||
        ability.en ||
        "名称待补充",
      en[`dota_tooltip_ability_${ability.internal_name}`] ||
        ability.en ||
        ability.zh ||
        "Name unavailable",
      ability.source_definition,
      ability.source_path || "scripts/npc/npc_abilities.txt",
      gameText(
        ability.description_zh,
        textValues(ability.values, ability, "zh-CN"),
        "zh-CN",
      ),
      gameText(
        ability.description_en,
        textValues(ability.values, ability, "en"),
        "en",
      ),
    );
  }
  for (const [index, relation] of relations.entries()) {
    if (index % 512 === 0) await yieldToRequests();
    if (/\p{Script=Han}/u.test(relation.labelZh)) continue;
    const label = attributeFieldLabel(
      meta.sourceCommit,
      relation.kind,
      relation.owner,
      relation.field,
    );
    if (label) {
      relation.labelZh = label.zh;
      relation.labelNote = label.note;
    }
  }
  const entries = catalogAttributeEntries(meta.sourceCommit, relations);
  const summaries = [];
  const spellings = new Map<string, string[]>();
  for (const [index, entry] of entries.entries()) {
    if (index % 16 === 0) await yieldToRequests();
    const { relations } = entry;
    const owners = [...new Set(relations.map((r) => `${r.zh} ${r.en}`))];
    const names = owners.join(" ");
    let phonetic = spellings.get(entry.zh);
    if (!phonetic) {
      const syllables = pinyin(entry.zh, {
        toneType: "none",
        type: "array",
        v: true,
      });
      phonetic = [syllables.join(""), syllables.map((s) => s[0]).join("")];
      spellings.set(entry.zh, phonetic);
    }
    summaries.push({
      id: entry.id,
      zh: entry.zh,
      en: entry.en,
      summary: entry.id.includes("~") ? "" : entry.summary,
      count: relations.length,
      owner: entry.id.includes("~") ? names : "",
      kinds: [...new Set(relations.map((r) => r.kind))],
      searchFields: {
        phonetic,
        enums: (entry.enumValues ?? []).map((v) =>
          [v.value, v.zh, v.en].join(" "),
        ),
        owners,
      },
      searchText: [
        entry.id,
        ...(entry.enumValues ?? []).map((v) => `${v.value} ${v.zh} ${v.en}`),
        entry.zh,
        entry.en,
        names,
        ...phonetic,
      ].join(" "),
    });
  }
  return {
    entries,
    abilityLevels,
    missing: [...(!items ? ["物品"] : []), ...(!units ? ["单位"] : [])],
    provenance: {
      source_repository: meta.sourceRepository,
      source_commit: meta.sourceCommit,
      client_version: meta.clientVersion,
      imported_at: new Date().toISOString(),
      importer_version: "attributes-v5",
      schema_version: "attribute-read-model-v5",
      parameter_labels: attributeParameterProvenance(meta.sourceCommit),
      field_labels: attributeFieldLabelProvenance(meta.sourceCommit),
      items: items?.provenance,
      units: units?.provenance,
    },
    summaries,
  };
}
