import {
  activePurpose,
  type AbilityAnnotation,
  type AbilityPurpose,
} from "@/domain/ability-purpose/model";
import type { PurposeTag } from "@/domain/ability-purpose/taxonomy";

/** Only a release's explicit delta is stored. Null ends a definition, not a zero value. */
export type PurposeChanges = Readonly<
  Record<
    string,
    | AbilityAnnotation
    | { parent: string }
    | { modifies: readonly PurposeTag[] }
    | Extract<AbilityPurpose, { status: "retired" }>
    | "unverified"
    | "slot"
    | null
  >
>;
export type PurposeIndex = ReadonlyMap<string, AbilityPurpose>;

export function applyChanges(
  previous: PurposeIndex,
  changes: PurposeChanges,
): PurposeIndex {
  const next = new Map(previous);
  const links = new Map<string, string>();
  for (const [id, row] of Object.entries(changes)) {
    if (row === null) next.delete(id);
    else if (typeof row === "string") next.set(id, { status: row });
    else if ("parent" in row) links.set(id, row.parent);
    else if ("modifies" in row)
      next.set(id, { status: "talent", tags: row.modifies });
    else if ("status" in row) next.set(id, row);
    else next.set(id, activePurpose(row));
  }
  // An unchanged button must pick up a reworked parent's new primary role.
  for (const [id, row] of next) {
    if (row.status === "linked" && !links.has(id)) links.set(id, row.parent);
  }
  for (const [id, parent] of links) {
    const effect = next.get(parent);
    if (effect?.status !== "active")
      throw new Error(`Missing parent ${parent} for ${id}`);
    next.set(id, { status: "linked", parent, main: effect.main });
  }
  return next;
}
