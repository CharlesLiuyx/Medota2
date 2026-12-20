"use client";

import {
  createContext,
  useContext,
  useId,
  useMemo,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ATTRIBUTES } from "@/domain/attributes";
import { useLocale } from "@/i18n/provider";
import { createTextMatcher } from "@/presentation/attribute-text";
import { displayName, type TooltipAbility } from "@/presentation/dota";
import type { EntityPreview } from "@/presentation/entity-preview";
import { usePageResource } from "./use-page-resource";
import { AbilityHoverCard } from "./ability-hover-card";
import { AbilityTextContext, referenceClass } from "./ability-text";
import { AbilityTooltip } from "./ability-tooltip";
import { FirstSkillSources, InlineAbilityName } from "./inline-ability-name";

export { AbilityText as HeroReferenceText } from "./ability-text";

type Spellbook = {
  abilities: readonly TooltipAbility[];
  tokens: Record<string, string>;
  assetVersion: string;
  local?: boolean;
};
const References = createContext<Spellbook | null>(null);
const noEntities: EntityPreview[] = [];

/** Full previews and inline terms share the page's pinned spellbook. */
export function HeroReferenceProvider({
  children,
  entities = noEntities,
  itemReferences,
  firstSkillSources,
  abilities,
  tokens,
  assetVersion,
  local,
}: Spellbook & {
  entities?: EntityPreview[];
  itemReferences?: Promise<EntityPreview[]>;
  firstSkillSources?: readonly string[];
  children: ReactNode;
}) {
  const locale = useLocale();
  // A language or version switch must not expose the last page's links.
  const pendingItems = usePageResource(itemReferences, { keepPrevious: false });
  const items = pendingItems?.length ? pendingItems : noEntities;
  const value = useMemo(
    () => ({ abilities, tokens, assetVersion, local }),
    [abilities, tokens, assetVersion, local],
  );
  const context = useMemo(() => {
    const objects = new Map(
      [...entities, ...items].map((entity) => [
        `${entity.kind}:${entity.key}`,
        entity,
      ]),
    );
    const match = createTextMatcher(locale, [
      ...ATTRIBUTES,
      ...abilities.map((ability) => {
        const name = displayName(ability.display_name, "", undefined, locale);
        return { id: `ability:${ability.internal_name}`, zh: name, en: name };
      }),
      ...Array.from(objects, ([id, { name }]) => ({ id, zh: name, en: name })),
    ]);
    return {
      match,
      entities: objects,
      skillLink: (internalName: string, text: string) => (
        <HeroAbilityLink internalName={internalName} className={referenceClass}>
          <InlineAbilityName
            internalName={internalName}
            assetVersion={assetVersion}
          >
            {text}
          </InlineAbilityName>
        </HeroAbilityLink>
      ),
    };
  }, [abilities, assetVersion, entities, items, locale]);
  return (
    <References.Provider value={value}>
      <AbilityTextContext.Provider value={context}>
        <FirstSkillSources.Provider value={firstSkillSources}>
          {children}
        </FirstSkillSources.Provider>
      </AbilityTextContext.Provider>
    </References.Provider>
  );
}

/** Mounted only while the preview is open. The page card owns the fragment ID. */
function HeroAbilityPreview({ ability }: { ability: TooltipAbility }) {
  const context = useContext(References)!;
  const id = useId();
  return (
    <AbilityTooltip
      id={id}
      ability={ability}
      tokens={context.tokens}
      assetVersion={context.assetVersion}
      adjustableLevel={context.local !== false}
    />
  );
}

export function HeroAbilityLink({
  internalName,
  ...props
}: Pick<
  ComponentProps<typeof AbilityHoverCard>,
  "children" | "className" | "linkProps" | "switchDelay"
> & {
  internalName: string;
}) {
  const context = useContext(References);
  const ability = context?.abilities.find(
    (entry) => entry.internal_name === internalName,
  );
  if (!ability) return props.children;
  return (
    <AbilityHoverCard
      {...props}
      href={
        context?.local === false
          ? `/abilities/${internalName}`
          : `#skill-${internalName}`
      }
      content={<HeroAbilityPreview ability={ability} />}
    />
  );
}
