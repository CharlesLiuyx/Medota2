import {
  conditionMet,
  legalConfigurations,
  resolveEffects,
  type AbilityPurpose,
  type ActivePurpose,
  type CastEvent,
  type EffectSet,
  type PurposeMode,
  type PurposeScope,
  type Requirement,
} from "./model";
import {
  METRIC_TAGS,
  metricTarget,
  STRENGTH_METRICS,
  type StrengthMetric,
  type StrengthLevel,
} from "./strength";
import {
  DIRECT_SIEGE,
  PURPOSE_TAGS,
  type PurposePath,
  type PurposeRole,
  type PurposeTag,
} from "./taxonomy";

export const PURPOSE_STATUSES = ["active", "retired", "unverified"] as const;
export function isPurposeStatus(
  status: string,
): status is (typeof PURPOSE_STATUSES)[number] {
  return (PURPOSE_STATUSES as readonly string[]).includes(status);
}
export interface PurposeFilter {
  roles: PurposeRole[];
  tags: PurposeTag[];
  paths: PurposePath[];
  primary: boolean;
  scope: PurposeScope;
  match: PurposeMode;
  facet?: string;
  recipient?: CastEvent["target"];
  metric?: StrengthMetric;
  level: StrengthLevel;
}

export const DEFAULT_PURPOSE: PurposeFilter = {
  roles: [],
  tags: [],
  paths: [],
  primary: false,
  scope: "base",
  match: "any",
  level: "max",
};

const aid = new Set<PurposeTag>([
  "heal",
  "barrier",
  "dispel",
  "survive",
  "revive",
  "invulnerable",
  "mitigate",
  "rescue",
  "relocate",
  "damageBlock",
  "physicalImmunity",
]);
const sight = new Set<PurposeTag>([
  "vision",
  "reveal",
  "trueSight",
  "information",
  "detect",
]);

export function matchesPath(
  path: PurposePath,
  effects: EffectSet,
  target?: CastEvent["target"],
): boolean {
  switch (path) {
    case "siege":
      return !!effects.buildings?.some((building) =>
        DIRECT_SIEGE.includes(building),
      );
    case "lane":
      return !!effects.wave;
    case "scout":
      return effects.tags.some((key) => sight.has(key));
    case "save":
      return (
        effects.tags.includes("rescue") ||
        ((target === "ally" ||
          effects.tags.some(
            (key) =>
              key === "friendly" || key === "either" || key === "relocate",
          )) &&
          effects.tags.some((key) => aid.has(key)))
      );
    default:
      return !!effects.buildings?.includes(path);
  }
}

export interface PurposeMatch {
  tags: PurposeTag[];
  paths: PurposePath[];
  via: Requirement[];
  event?: CastEvent;
}

function accepts<T>(
  selected: readonly T[],
  valid: (value: T) => boolean,
  all: boolean,
) {
  return (
    !selected.length || (all ? selected.every(valid) : selected.some(valid))
  );
}

function covers(
  filter: PurposeFilter,
  entry: ActivePurpose,
  effects: EffectSet,
  target?: CastEvent["target"],
) {
  const all = filter.match !== "any";
  const has = (tag: PurposeTag) =>
    tag === "building"
      ? !!effects.buildings?.some(
          (path) => path !== "anchor" && path !== "collide",
        )
      : effects.tags.includes(tag);
  return (
    accepts(
      filter.roles,
      (role) =>
        filter.primary
          ? role === entry.main
          : effects.tags.some((tag) => PURPOSE_TAGS[tag].role === role),
      all && !filter.primary,
    ) &&
    accepts(filter.tags, has, all) &&
    accepts(filter.paths, (path) => matchesPath(path, effects, target), all)
  );
}

function matchEffects(
  filter: PurposeFilter,
  entry: ActivePurpose,
  effects: EffectSet,
  selected: ReadonlySet<Requirement>,
  event?: CastEvent,
): PurposeMatch | null {
  if (!covers(filter, entry, effects, event?.target)) return null;
  const via = new Set(selected);
  // A fixed loadout may have unrelated items. Show the minimum requirements
  // for this match, keeping the same facet and same cast event throughout.
  for (const key of selected) {
    if (
      key.startsWith("facet:") ||
      entry.requires?.includes(key) ||
      event?.requires?.includes(key)
    )
      continue;
    via.delete(key);
    const without = resolveEffects(entry, via);
    if (
      !without ||
      !covers(filter, entry, without) ||
      (event && !validEvent(event, via, without))
    )
      via.add(key);
    else if (!event) effects = without;
  }
  const tags = effects.tags.filter(
    (tag) =>
      filter.tags.includes(tag) ||
      (!filter.primary &&
        filter.roles.some((role) => PURPOSE_TAGS[tag].role === role)),
  );
  if (
    filter.tags.includes("building") &&
    effects.buildings?.some(
      (path) => path !== "anchor" && path !== "collide",
    ) &&
    !tags.includes("building")
  )
    tags.push("building");
  return {
    tags,
    paths: filter.paths.filter((path) =>
      matchesPath(path, effects, event?.target),
    ),
    via: [...selected].filter((key) => via.has(key)),
    ...(event ? { event } : {}),
  };
}
function validEvent(
  event: CastEvent,
  selected: ReadonlySet<Requirement>,
  effects: EffectSet,
) {
  return (
    conditionMet(event, selected) &&
    event.tags.every((tag) => effects.tags.includes(tag)) &&
    (event.buildings ?? []).every((path) =>
      effects.buildings?.includes(path),
    ) &&
    (!event.wave || effects.wave)
  );
}

/** Used unchanged on the server, in the replica, and to explain each result. */
export function matchPurpose(
  entry: AbilityPurpose | undefined,
  filter: PurposeFilter,
): PurposeMatch | null {
  if (entry?.status !== "active") return null;
  if (
    filter.primary &&
    filter.roles.length &&
    !filter.roles.includes(entry.main)
  )
    return null;
  for (const selected of legalConfigurations(entry, filter.scope)) {
    if (filter.facet && !selected.has(`facet:${filter.facet}`)) continue;
    const effects = resolveEffects(entry, selected);
    if (!effects) continue;
    if (filter.match !== "cast") {
      const result = matchEffects(filter, entry, effects, selected);
      if (result) return result;
    } else {
      for (const event of entry.events ?? []) {
        if (filter.recipient && filter.recipient !== event.target) continue;
        if (
          filter.metric &&
          (event.target !== metricTarget(filter.metric) ||
            !event.tags.includes(
              METRIC_TAGS[STRENGTH_METRICS[filter.metric].input],
            ))
        )
          continue;
        if (!validEvent(event, selected, effects)) continue;
        const result = matchEffects(filter, entry, event, selected, event);
        if (result) return result;
      }
    }
  }
  return null;
}

export function hiddenFromCurrent(entry?: AbilityPurpose) {
  return entry?.status === "retired" || entry?.status === "unverified";
}
