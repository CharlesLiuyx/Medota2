import type { Locale } from "@/i18n/locale";
import type { AbilityStatCell } from "@/presentation/ability-table-columns";
import {
  catalogNumericValue,
  formatCatalogNumberText,
} from "@/presentation/catalog-table";
import type { CatalogTableEntry } from "./entity-catalog-table";
import { EntityReference } from "./entity-reference";

// These columns can contain unlike units. Sort by the named parameter first,
// then compare the unrounded level values inside each group.
const mixed = new Set([
  "effect:primary",
  "effect:growth",
  "effect:weaken",
  "effect:buff",
  "effect:defense",
  "effect:heal",
  "effect:concealment",
]);

export function abilityTableStat(
  key: string,
  label: string,
  cell: AbilityStatCell,
  locale: Locale,
): CatalogTableEntry["fields"][number] {
  const rows = cell.parts.map((part) => ({
    ...part,
    name: locale === "en" ? part.en : part.zh,
  }));
  const first = rows[0];
  return {
    key,
    label,
    value: first.value,
    samples: rows.flatMap((row) => [row.name, row.value]),
    sortGroup:
      (mixed.has(key) ? first.name : "") +
      (first.value.includes("%") ? "%" : ""),
    sortValue: catalogNumericValue(first.value),
    renderValue: (digits) => (
      <span className="inline-flex max-w-full flex-col gap-1">
        {rows.map(({ attributeId, field, name, value }) => (
          <span key={field} className="block" data-ability-field={field}>
            {name.toLowerCase() !== label.toLowerCase() && (
              <span className="block text-[11px] leading-4 text-[var(--text-secondary)]">
                {name}
              </span>
            )}
            <EntityReference
              entity={{
                kind: "attribute",
                key: attributeId,
                name,
                href: `/attributes/${encodeURIComponent(attributeId)}`,
                attributeValue: value,
                attributeField: field,
              }}
              inline
              icon={false}
            >
              {formatCatalogNumberText(value, digits)}
            </EntityReference>
          </span>
        ))}
      </span>
    ),
  };
}
