import "server-only";
import { ResourceCache } from "@/lib/resource-cache";

// Page and image routes can live in different Next.js bundles. Share only a
// short list of candidate names here. No bytes or access decisions cross pools.
const runtime = globalThis as typeof globalThis & {
  medota2PickerKeys?: ResourceCache<readonly string[]>;
};
const groups = (runtime.medota2PickerKeys ??= new ResourceCache<
  readonly string[]
>({
  entries: 8,
  bytes: 64 * 1024,
}));

export function rememberPickerKeys(
  version: string,
  items: readonly { internalName: string }[],
) {
  if (!groups.has(version) && items.length)
    groups.set(
      version,
      items.slice(0, 64).map((item) => item.internalName),
    );
}

export function pickerIconGroup(version: string, key: string, width: number) {
  if (![48, 96, 128, 256].includes(width)) return;
  const keys = groups.peek(version);
  if (keys?.includes(key)) return keys;
}
