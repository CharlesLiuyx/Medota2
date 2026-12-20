import { Infinity as PassiveIcon } from "lucide-react";
export function AbilityTypeLabel({
  ultimate,
  passive,
  compact = false,
  children,
}: {
  ultimate?: boolean;
  passive?: boolean;
  compact?: boolean;
  children: string;
}) {
  if (!ultimate && !passive) return children;
  const style = ultimate
    ? "bg-[#f5cf83] font-bold text-[#30200e]"
    : "bg-[#82d9e5]/10 text-[#9edfe8] ring-1 ring-inset ring-[#82d9e5]/35";
  return (
    <span
      data-ability-type={ultimate ? "ultimate" : "passive"}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-sm align-middle tracking-wide ${compact ? "px-1" : "px-1.5 py-0.5 text-xs leading-4"} ${style}`}
    >
      {passive && (
        <PassiveIcon
          aria-hidden="true"
          size={compact ? 11 : 14}
          strokeWidth={2.2}
        />
      )}
      {children}
    </span>
  );
}
