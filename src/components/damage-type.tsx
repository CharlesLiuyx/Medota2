import type { ReactNode } from "react";
import { CircleOff, Diamond, Sword, Zap } from "lucide-react";

const types = {
  DAMAGE_TYPE_PHYSICAL: [Sword, "text-[#ffb080]"],
  DAMAGE_TYPE_MAGICAL: [Zap, "text-[#b5baff]"],
  DAMAGE_TYPE_PURE: [Diamond, "text-[#f2f8ff]"],
  DAMAGE_TYPE_NONE: [CircleOff, "text-[#b2bcc7]"],
} as const;

/** Keep the original localized wording, including inline references in prose. */
export function DamageType({
  code,
  children,
  inline = false,
}: {
  code: unknown;
  children?: ReactNode;
  inline?: boolean;
}) {
  if (typeof code !== "string" || !Object.hasOwn(types, code)) return children;
  const [Icon, color] = types[code as keyof typeof types];
  if (children === undefined)
    return (
      <Icon
        data-damage-type={code}
        aria-hidden
        className={`size-[1.08em] shrink-0 ${color}`}
        strokeWidth={2.4}
      />
    );
  return (
    <span
      data-damage-type={code}
      className={`inline-flex max-w-full items-center gap-1 font-semibold ${color} ${inline ? "align-baseline" : "rounded-sm bg-current/10 px-1.5 align-top leading-4 ring-1 ring-inset ring-current/20"}`}
    >
      <Icon
        aria-hidden="true"
        className="size-[1.08em] shrink-0"
        strokeWidth={2.4}
      />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </span>
  );
}
