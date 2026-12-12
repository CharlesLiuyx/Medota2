export function versions(
  pins: Record<"node" | "pnpm" | "next" | "postgres", string>,
  get?: (url: string) => Promise<unknown>,
): Promise<
  Array<{ name: string; current: string; latest: string; review: boolean }>
>;
