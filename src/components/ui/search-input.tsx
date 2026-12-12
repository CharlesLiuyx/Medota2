"use client";
import { useState, type ComponentProps } from "react";

/** Keep IME drafts local. Consumers only see committed search terms. */
export function SearchInput({
  value,
  onQuery,
  onKeyDown,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string;
  onQuery: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      maxLength={100}
      {...props}
      value={draft ?? value}
      onCompositionStart={(e) => setDraft(e.currentTarget.value)}
      onCompositionEnd={(e) => {
        setDraft(null);
        onQuery(e.currentTarget.value);
      }}
      onChange={(e) => {
        if ((e.nativeEvent as InputEvent).isComposing) setDraft(e.target.value);
        else {
          setDraft(null);
          onQuery(e.target.value);
        }
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) {
          e.stopPropagation();
          return;
        }
        onKeyDown?.(e);
      }}
    />
  );
}
