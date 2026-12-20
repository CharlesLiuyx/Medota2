"use client";

import { createContext, useContext, type ComponentProps } from "react";
import Link from "./version-link";
import { HoverTooltip } from "./ui/hover-tooltip";

const OpenAbilities = createContext<readonly string[]>([]);

// Container queries inside the skill card need an explicit panel width.
// The shared tooltip owns positioning and is the only scroll container.
export function AbilityHoverCard({
  href,
  children,
  content,
  ...trigger
}: Pick<
  ComponentProps<typeof HoverTooltip>,
  "href" | "children" | "content" | "className" | "linkProps" | "switchDelay"
>) {
  const ancestors = useContext(OpenAbilities);
  // Descriptions often mention the skill itself or another skill that links back.
  if (href && ancestors.includes(href)) {
    const props = {
      className: trigger.className,
      ...trigger.linkProps,
    };
    return href.startsWith("#") ? (
      <a href={href} {...props}>
        {children}
      </a>
    ) : (
      <Link href={href} prefetch={false} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <HoverTooltip
      {...trigger}
      href={href}
      width={500}
      avoidAnchor
      content={() => (
        <OpenAbilities.Provider value={href ? [...ancestors, href] : ancestors}>
          <div
            data-ability-hover=""
            className="hero-detail max-[28rem]:[&_[data-ability-header]]:flex-col max-[28rem]:[&_[data-ability-level-controls]]:max-w-full"
          >
            {typeof content === "function" ? content() : content}
          </div>
        </OpenAbilities.Provider>
      )}
    >
      {children}
    </HoverTooltip>
  );
}
