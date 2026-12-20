"use client";
import { useTranslations } from "@/i18n/provider";

import { abilityIconSrc, HERO_SKILL_SIZES } from "@/domain/viewport-assets";
import { CatalogImage } from "./catalog-image";
import { Sparkles } from "lucide-react";
import { useState } from "react";

export function AbilityIcon({
  internalName,
  name,
  assetVersion,
  large = false,
  compact = false,
  firstRow = false,
}: {
  internalName: string;
  name: string;
  assetVersion: string;
  large?: boolean;
  compact?: boolean;
  firstRow?: boolean;
}) {
  const t = useTranslations();
  const src = abilityIconSrc(internalName, assetVersion);
  // A hero's first three shortcuts and cards are visible together. Request
  // the larger candidate once for both, keeping the shortcut's CSS size.
  const sizes =
    compact && !firstRow
      ? "36px"
      : large
        ? "(min-width: 640px) 80px, 64px"
        : HERO_SKILL_SIZES;
  const [failed, setFailed] = useState(false);
  const size = compact ? "size-9" : large ? "size-16 sm:size-20" : "size-14";
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-[linear-gradient(145deg,var(--surface-elevated),var(--surface-sunken))] text-[var(--text-muted)] ${size}`}
      role={failed ? "img" : undefined}
      aria-label={failed ? t("{name} 图标未提供", { name }) : undefined}
    >
      <Sparkles className={large ? "size-8" : "size-5"} aria-hidden="true" />
      {!failed && (
        <CatalogImage
          large={large || firstRow}
          src={src}
          alt={t("{name} 图标", { name })}
          sizes={sizes}
          className="object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
