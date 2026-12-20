import type { PurposeIndex } from "@/data/ability-purposes/definitions";
import type { UpdateInputs } from "@/data/ability-purposes/reviews/types";
import type {
  EntityVersionChange,
  EntityVersionSnapshot,
} from "@/domain/entity-version-diff";

export function changedAbility({
  entityType: kind,
  entityKey: key,
}: Pick<EntityVersionChange, "entityType" | "entityKey">): string | undefined {
  if (kind === "ability") return key;
  const parts = key.split(":");
  if (kind === "relation" && parts[0] === "ability-id") return parts[1];
  if (
    kind === "relation" &&
    ["hero-ability", "facet-ability"].includes(parts[0])
  )
    return parts.at(-1);
  if (
    ["localization", "source_structure", "mechanism", "asset_binding"].includes(
      kind,
    ) &&
    ["ability", "ability-modifier"].includes(parts[0])
  )
    return parts[1];
}

export function changeSubject(change: EntityVersionChange) {
  const ability = changedAbility(change);
  if (ability) return `ability:${ability}`;
  const { entityKey: key, entityType: kind } = change;
  const [type, id] = key.split(":");
  if (kind === "facet") return `hero:${type}`;
  if (kind === "hero" || kind === "unit") return `${kind}:${key}`;
  if (type === "hero" || type === "hero-role") return `hero:${id}`;
  return `${kind}:${key}`;
}

type Edge = (from: string, to: string) => void;
// Only objects that exist in one of the two snapshots can be targets of
// manual links. In particular, a typo in an announcement must not create a
// new ability just by attaching a review to it.
export function reviewSubjects(
  endpoints: readonly [EntityVersionSnapshot, PurposeIndex][],
) {
  const subjects = new Set([
    "rule:all",
    "rule:facets",
    "rule:strength",
    "rule:units",
    "rule:buildings",
    "rule:lane",
    "rule:vision",
    "rule:economy",
    "scepter",
    "shard",
  ]);
  for (const [catalog, index] of endpoints) {
    for (const id of index.keys()) subjects.add(`ability:${id}`);
    for (const { key } of catalog.groups.ability?.entities ?? [])
      subjects.add(`ability:${key}`);
    for (const { key } of catalog.groups.unit?.entities ?? [])
      subjects.add(`unit:${key}`);
    for (const { key, fields } of catalog.groups.hero?.entities ?? []) {
      subjects.add(`hero:${key}`);
      subjects.add(`hero:${fields.hero_id}`);
    }
    for (const { fields } of catalog.groups.facet?.entities ?? [])
      subjects.add(`facet:${fields.facet_key}`);
  }
  return subjects;
}
function catalogEdges(catalog: EntityVersionSnapshot, add: Edge) {
  for (const { key, fields } of catalog.groups.hero?.entities ?? [])
    add(`hero:${key}`, `hero:${fields.hero_id}`);
  for (const { key, fields } of catalog.groups.relation?.entities ?? []) {
    if (key.startsWith("ability-id:")) {
      add(`ability-id:${fields.ability_id}`, `ability:${fields.internal_name}`);
    } else if (fields.ability_internal_name && fields.hero_id) {
      add(`hero:${fields.hero_id}`, `ability:${fields.ability_internal_name}`);
      if (fields.facet_key)
        add(
          `facet:${fields.facet_key}`,
          `ability:${fields.ability_internal_name}`,
        );
    }
  }
  for (const { fields } of catalog.groups.mechanism?.entities ?? []) {
    for (const mod of (fields.modifiers ?? []) as Array<{ key: string }>) {
      if (mod.key.startsWith("special_bonus_"))
        add(`ability:${mod.key}`, `ability:${fields.ability}`);
    }
  }
  for (const { key, fields } of catalog.groups.unit?.entities ?? []) {
    if (fields.summonAbility)
      add(`unit:${key}`, `ability:${fields.summonAbility}`);
    for (const ability of (fields.abilities ?? []) as string[]) {
      add(`ability:${ability}`, `unit:${key}`);
      add(`unit:${key}`, `ability:${ability}`);
    }
  }
}

function indexEdges(index: PurposeIndex, add: Edge) {
  for (const [id, entry] of index) {
    const target = `ability:${id}`;
    if (entry.status === "linked") {
      add(`ability:${entry.parent}`, target);
      add(target, `ability:${entry.parent}`);
    }
    if (entry.status !== "active") continue;
    if (entry.needs) add(`ability:${entry.needs}`, target);
    const rows = [entry, ...(entry.branches ?? []), ...(entry.events ?? [])];
    for (const row of rows) {
      for (const key of [...(row.requires ?? []), ...(row.excludes ?? [])]) {
        if (key.startsWith("talent:")) add(`ability:${key.slice(7)}`, target);
        else add(key, target);
      }
    }
    add("rule:all", target);
    if (entry.facets?.length) add("rule:facets", target);
    if (entry.strength) add("rule:strength", target);
    if (entry.carrier || rows.some((r) => r.tags.includes("summon")))
      add("rule:units", target);
    if (rows.some((r) => r.buildings?.length)) add("rule:buildings", target);
    if (rows.some((r) => r.wave)) add("rule:lane", target);
    if (
      entry.main === "intel" ||
      rows.some((r) =>
        r.tags.some((t) =>
          ["reveal", "vision", "trueSight", "invisible", "detect"].includes(t),
        ),
      )
    )
      add("rule:vision", target);
    if (entry.main === "growth") add("rule:economy", target);
  }
}

/** Add both endpoints before traversal. Removal of a link is itself an input. */
export function buildDependencies(
  endpoints: readonly [EntityVersionSnapshot, PurposeIndex][],
  links: UpdateInputs["links"],
) {
  const edges = new Map<string, Set<string>>();
  const add: Edge = (from, to) => {
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from)!.add(to);
  };
  for (const [catalog, index] of endpoints) {
    catalogEdges(catalog, add);
    indexEdges(index, add);
  }
  if (links.length) {
    const known = reviewSubjects(endpoints);
    for (const link of links) if (known.has(link.to)) add(link.from, link.to);
  }
  return edges;
}

export function propagateEvidence(
  evidence: Map<string, Set<string>>,
  edges: Map<string, Set<string>>,
) {
  // Iterating a Map visits newly added keys once, including cycles and mixed old/new paths.
  for (const [key] of evidence) {
    for (const next of edges.get(key) ?? []) {
      if (!evidence.has(next)) evidence.set(next, new Set());
      evidence.get(next)!.add(`via:${key}`);
    }
  }
}
