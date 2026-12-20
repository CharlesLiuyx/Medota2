import { Search, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

// Keep the field in place as the count, clear action and hints change.
export function CatalogSearchField({
  children,
  label,
  clearLabel,
  onClear,
  iconOnly = false,
  className = "basis-full sm:w-60 sm:flex-none sm:basis-auto",
}: {
  children: ReactNode;
  label: string;
  clearLabel?: string;
  onClear: () => void;
  iconOnly?: boolean;
  className?: string;
}) {
  const field = useRef<HTMLLabelElement>(null);
  const padding = !clearLabel
    ? ""
    : iconOnly
      ? "[&_input]:pr-9"
      : "[&_input]:pr-9 sm:[&_input]:pr-24";
  return (
    <div className={`relative min-w-0 ${className} ${padding}`}>
      <label ref={field} className="block">
        <Search
          aria-hidden
          className="absolute left-1.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
        />
        <span className="sr-only">{label}</span>
        {children}
      </label>
      {clearLabel && (
        <button
          type="button"
          aria-label={clearLabel}
          className="absolute right-0 top-1/2 flex h-8 min-w-8 -translate-y-1/2 items-center justify-center gap-1 px-1.5 text-[11px] whitespace-nowrap text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          onClick={() => {
            onClear();
            field.current?.control?.focus({ preventScroll: true });
          }}
        >
          <X aria-hidden className="size-3.5" />
          {!iconOnly && <span className="hidden sm:inline">{clearLabel}</span>}
        </button>
      )}
    </div>
  );
}

export function CatalogCount({
  count,
  total,
}: {
  count: number;
  total: number;
}) {
  // Reserve the total's actual text width, including fractional glyph metrics.
  return (
    <span
      data-total={total}
      className="inline-grid justify-items-end tabular-nums before:invisible before:col-start-1 before:row-start-1 before:content-[attr(data-total)]"
    >
      <span className="col-start-1 row-start-1">{count}</span>
    </span>
  );
}

export function CatalogHeader({
  header,
  children,
  viewSwitch,
  inlineForm = false,
}: {
  header: ReactNode;
  children: ReactNode;
  viewSwitch?: ReactNode;
  inlineForm?: boolean;
}) {
  return (
    <div
      data-catalog-header
      className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3"
    >
      <div className="flex flex-wrap items-center gap-3 lg:min-h-8 lg:self-start">
        {header}
        {viewSwitch}
        {viewSwitch && <div data-catalog-table-tools className="min-w-0" />}
      </div>
      <div
        className={
          inlineForm
            ? "contents"
            : "w-full min-w-0 lg:ml-auto lg:w-auto lg:max-w-[calc(100%_-_12rem)]"
        }
      >
        {children}
      </div>
    </div>
  );
}
