"use client";

import { Sparkles } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { abilityIconSrc, HERO_SKILL_SIZES } from "@/domain/viewport-assets";
import { CatalogImage } from "./catalog-image";
import styles from "./entity-reference.module.css";

export { abilityIconSrc };

// Only exact, versioned sources already requested by this hero's first row
// should reuse its larger candidate. Other inline icons stay small.
export const FirstSkillSources = createContext<readonly string[] | undefined>(
  undefined,
);

type AbilityImage =
  | { internalName: string; assetVersion: string | null }
  | { icon: string | undefined };

/** A decorative glyph only. The surrounding text owns its link and accessible name. */
export function InlineAbilityName({
  children,
  ...image
}: AbilityImage & { children: ReactNode }) {
  const src =
    "icon" in image
      ? image.icon
      : image.assetVersion &&
        abilityIconSrc(image.internalName, image.assetVersion);
  const [failed, setFailed] = useState<string>();
  const firstRow = useContext(FirstSkillSources);
  return (
    <span className={styles.inline}>
      <span className={styles.icon} aria-hidden="true">
        {src && src !== failed ? (
          <CatalogImage
            src={src}
            alt=""
            sizes={firstRow?.includes(src) ? HERO_SKILL_SIZES : "16px"}
            large={false}
            className="object-cover"
            onError={() => setFailed(src)}
          />
        ) : (
          <Sparkles />
        )}
      </span>
      {children}
    </span>
  );
}
