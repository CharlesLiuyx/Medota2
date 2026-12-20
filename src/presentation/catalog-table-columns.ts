import type {
  CalculationBasis,
  ScenarioVersion,
} from "@/domain/ability-purpose/benchmark";
import type { AbilityCalculation } from "@/domain/ability-purpose/ratings";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import type { AbilityStatCell } from "./ability-table-columns";
import { heroStatLabels } from "./hero-stat-labels";
import { HERO_ROLES } from "@/domain/heroes";
import {
  attributeDefinition,
  HERO_ATTRIBUTE_FIELDS,
  type AttributeEntry,
  type AttributeOwnerKind,
} from "@/domain/attributes";
import type { AttributeEnumValue } from "@/domain/attribute-enums";

export interface CatalogAttributeColumn {
  key: string;
  attributeId: string;
  field: string;
  zh: string;
  en: string;
  ownerZh?: string;
  ownerEn?: string;
  enumValues?: AttributeEnumValue[];
}
export interface CatalogAttributeMatrix {
  columns: CatalogAttributeColumn[];
  values: Record<string, Record<string, string[]>>;
}
export interface CatalogAttributeResponse extends CatalogAttributeMatrix {
  version: 1;
  release: string;
  kind: AttributeOwnerKind;
  datasetVersionId: string;
}
export type CatalogComparisonColumn = Omit<
  CatalogAttributeColumn,
  "attributeId"
> & {
  comparison: true;
  attributeId?: never;
};
export type CatalogColumnValue =
  string[] | AbilityStatCell | AbilityCalculation;
export interface CatalogAttributeManifest {
  version: 2;
  release: string;
  kind: AttributeOwnerKind;
  datasetVersionId: string;
  resourceId: string;
  benchmark?: ScenarioVersion;
  columns: (CatalogAttributeColumn | CatalogComparisonColumn)[];
}
export interface CatalogAttributeValues {
  version: 2;
  resourceId: string;
  calculationLevel?: StrengthLevel;
  calculationBasis?: CalculationBasis;
  loadedColumns: string[];
  values: Record<string, Record<string, CatalogColumnValue>>;
}
export const catalogAttributeColumnKey = (id: string, field: string) =>
  `attribute:${JSON.stringify([id, field])}`;

/** Preserve semantic identity and raw field; unrelated owner parameters never merge. */
export function buildCatalogAttributeMatrix(
  entries: readonly AttributeEntry[],
  kind: AttributeOwnerKind,
  selected?: ReadonlySet<string>,
): CatalogAttributeMatrix {
  const columns = new Map<string, CatalogAttributeColumn>();
  const values: CatalogAttributeMatrix["values"] = Object.create(null);
  for (const entry of entries) {
    for (const relation of entry.relations) {
      if (relation.kind !== kind) continue;
      const key = catalogAttributeColumnKey(entry.id, relation.field);
      if (!columns.has(key))
        columns.set(key, {
          key,
          attributeId: entry.id,
          field: relation.field,
          zh:
            (kind !== "ability" || relation.labelZh !== "未命名参数") &&
            /\p{Script=Han}/u.test(relation.labelZh)
              ? relation.labelZh
              : ((kind === "hero"
                  ? heroStatLabels[relation.field]
                  : undefined) ?? entry.zh),
          en:
            relation.labelEn &&
            (kind !== "ability" || relation.labelEn !== "Unnamed parameter") &&
            relation.labelEn !== relation.field
              ? relation.labelEn
              : kind === "ability" && !entry.id.includes("~")
                ? entry.en
                : `${entry.en} · ${relation.field}`,
          ...(entry.id.includes("~")
            ? { ownerZh: relation.zh, ownerEn: relation.en }
            : {}),
          ...(entry.enumValues ? { enumValues: entry.enumValues } : {}),
        });
      if (selected && !selected.has(key)) continue;
      const owner = (values[relation.owner] ??= Object.create(null));
      (owner[key] ??= []).push(relation.value);
    }
  }
  return { columns: [...columns.values()], values };
}

export const HERO_ROLE_TABLE_COLUMNS = HERO_ROLES.map((role) => `role:${role}`);

// Reserve the actual column positions while the release manifest is in flight.
// The manifest remains authoritative for available columns and localized names.
function heroAttributeHeading(field: string): CatalogAttributeColumn {
  const attributeId = HERO_ATTRIBUTE_FIELDS[field];
  const attribute = attributeDefinition(attributeId)!;
  return {
    key: catalogAttributeColumnKey(attributeId, field),
    attributeId,
    field,
    zh: heroStatLabels[field] ?? attribute.zh,
    en: `${attribute.en} · ${field}`,
  };
}

/** Preserve the reviewed overview, with individual role levels at the end. */
const heroDefaults = [
  "entity",
  "category",
  "base_strength",
  heroAttributeHeading("strength_gain"),
  "base_agility",
  heroAttributeHeading("agility_gain"),
  "base_intelligence",
  heroAttributeHeading("intelligence_gain"),
  "movement_speed",
  heroAttributeHeading("base_armor"),
  heroAttributeHeading("night_vision"),
  "complexity",
  heroAttributeHeading("base_health_regen"),
  heroAttributeHeading("base_attack_damage_min"),
  heroAttributeHeading("base_attack_damage_max"),
  heroAttributeHeading("base_attack_speed"),
  heroAttributeHeading("attack_rate"),
  heroAttributeHeading("attack_range"),
  ...HERO_ROLE_TABLE_COLUMNS,
];
export const HERO_DEFAULT_TABLE_COLUMNS = heroDefaults.map((column) =>
  typeof column === "string" ? column : column.key,
);
export const pendingHeroColumns = heroDefaults.filter(
  (column) => typeof column !== "string",
);

export interface CatalogTablePreferences {
  columns: string[] | null;
  strengthHidden?: boolean;
  decimals: Record<string, number>;
  frozenThrough?: string | null;
}
// Saved pre-DPS table layouts and bookmarks use the old cycle column ID.
export function currentColumnKey(
  kind: AttributeOwnerKind | undefined,
  key: string,
) {
  return kind === "ability" && key === "calc:cycleDps" ? "calc:dps" : key;
}
export function parseCatalogTablePreferences(
  raw: string | null,
  kind?: AttributeOwnerKind,
): CatalogTablePreferences {
  const fallback = { columns: null, decimals: {} };
  if (raw === null) return fallback;
  try {
    const value = JSON.parse(raw);
    if (
      value?.version !== 1 ||
      (value.columns !== null &&
        (!Array.isArray(value.columns) ||
          !value.columns.every(
            (key: unknown) => typeof key === "string" && key.length <= 2048,
          )))
    )
      return fallback;
    const keys =
      value.columns === null
        ? null
        : [
            ...new Set<string>(
              value.columns.flatMap((key: string) =>
                kind === "hero" && key === "roles"
                  ? HERO_ROLE_TABLE_COLUMNS
                  : [currentColumnKey(kind, key)],
              ),
            ),
          ];
    if (keys && !keys.includes("entity")) keys.unshift("entity");
    const decimals = Object.fromEntries(
      Object.entries(value.decimals ?? {})
        .filter(
          ([key, digits]) =>
            key.length <= 2048 &&
            typeof digits === "number" &&
            Number.isInteger(digits) &&
            digits >= 0 &&
            digits <= 10,
        )
        .map(([key, digits]) => [currentColumnKey(kind, key), digits]),
    );
    return {
      columns: keys,
      ...(kind === "ability" && value.strengthHidden === true
        ? { strengthHidden: true }
        : {}),
      decimals: decimals as Record<string, number>,
      ...(value.frozenThrough === null ||
      (typeof value.frozenThrough === "string" &&
        value.frozenThrough.length <= 2048)
        ? {
            frozenThrough:
              kind === "hero" && value.frozenThrough === "roles"
                ? HERO_ROLE_TABLE_COLUMNS.at(-1)
                : value.frozenThrough === null
                  ? null
                  : currentColumnKey(kind, value.frozenThrough),
          }
        : {}),
    };
  } catch {
    return fallback;
  }
}
export function parseCatalogColumns(raw: string | null): string[] | null {
  return parseCatalogTablePreferences(raw).columns;
}
