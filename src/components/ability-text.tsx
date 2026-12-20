"use client";

import { DamageType } from "./damage-type";
import { createContext, useContext, type ReactNode } from "react";
import { attributeDefinition } from "@/domain/attributes";
import { useLocale, useTranslations } from "@/i18n/provider";
import type { createTextMatcher } from "@/presentation/attribute-text";
import type { EntityPreview } from "@/presentation/entity-preview";
import { EntityReference, EntitySummaryCard } from "./entity-reference";
import { HoverTooltip } from "./ui/hover-tooltip";

export const AbilityTextContext = createContext<{
  match: ReturnType<typeof createTextMatcher>;
  entities: Map<string, EntityPreview>;
  skillLink: (internalName: string, text: string) => ReactNode;
} | null>(null);

export const referenceClass =
  "pointer-events-auto inline rounded-sm underline decoration-current/35 decoration-dotted underline-offset-2 hover:text-[#f3d58e] focus-visible:outline-2 focus-visible:outline-[#e4c584]";

/** Resolve references only against the surrounding page's version and language. */
export function AbilityText({ text }: { text: string }) {
  const context = useContext(AbilityTextContext);
  const locale = useLocale();
  const t = useTranslations();
  if (!context) return text;
  return context.match(text).map((part, index) => {
    const key = part.attributeId;
    if (!key) return part.text;
    if (key.startsWith("ability:")) {
      return (
        <span className="inline-block max-w-full align-baseline" key={index}>
          {context.skillLink(key.slice("ability:".length), part.text)}
        </span>
      );
    }
    const entity = context.entities.get(key);
    if (entity)
      return (
        <span
          className="inline-block max-w-full align-baseline pointer-events-auto underline decoration-current/35 decoration-dotted underline-offset-2"
          key={index}
        >
          <EntityReference entity={entity} inline>
            {part.text}
          </EntityReference>
        </span>
      );
    const definition = attributeDefinition(key);
    if (!definition) return part.text;
    return (
      <HoverTooltip
        key={index}
        href={`/attributes/${encodeURIComponent(key)}${part.enumValue ? `#${encodeURIComponent(part.enumValue)}` : ""}`}
        className={referenceClass}
        content={
          <EntitySummaryCard
            entity={{
              key,
              kind: "attribute",
              href: `/attributes/${encodeURIComponent(key)}`,
              name: locale === "en" ? definition.en : definition.zh,
              description: t(definition.summary),
            }}
          />
        }
      >
        <DamageType code={part.enumValue} inline>
          {part.text}
        </DamageType>
      </HoverTooltip>
    );
  });
}
