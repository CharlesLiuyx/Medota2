"use client";
import type { ReactNode } from "react";
import { useTranslations } from "@/i18n/provider";
import { EntityReference, EntitySummaryCard } from "./entity-reference";
import { attributePreview } from "@/presentation/entity-preview";
import {
  attributeDefinition,
  attributeId,
  type AttributeOwnerKind,
} from "@/domain/attributes";
export function AttributeLink({
  kind,
  owner,
  field,
  labelToken,
  children,
  label: explicitLabel,
  icon = true,
  detail,
  value,
}: {
  kind: AttributeOwnerKind;
  owner: string;
  field: string;
  labelToken?: string;
  children: ReactNode;
  label?: string;
  icon?: boolean;
  detail?: ReactNode;
  value?: string;
}) {
  const t = useTranslations();
  const definition = attributeDefinition(
    attributeId(kind, owner, field, labelToken),
  );
  const label =
    explicitLabel ??
    (typeof children === "string" ? children : t(definition?.zh ?? field));
  const entity = {
    ...attributePreview(kind, owner, field, label, t, labelToken),
    attributeField: field,
    attributeValue:
      value ??
      (typeof children === "string" && /^[+-]?[\d.]+%?$/.test(children)
        ? children
        : undefined),
  };
  return (
    <EntityReference
      entity={entity}
      preview={
        detail && (
          <>
            {detail}
            <EntitySummaryCard entity={entity} />
          </>
        )
      }
      inline
      icon={icon}
    >
      {children}
    </EntityReference>
  );
}
