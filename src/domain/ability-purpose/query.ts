import { DEFAULT_PURPOSE, type PurposeFilter } from "./filter";
import { METRIC_KEYS } from "./strength";
import { RECIPIENTS, type Recipient } from "./model";
import { ROLE_KEYS, PATH_KEYS, PURPOSE_TAGS, TAG_BY_ID } from "./taxonomy";

export const PURPOSE_PARAMS = [
  "purpose",
  "tag",
  "path",
  "primary",
  "match",
  "target",
  "scope",
  "facet",
  "metric",
  "level",
] as const;

export function parsePurposeQuery(
  params: Record<string, string | string[] | undefined>,
  errors: string[],
): PurposeFilter | undefined {
  function values(name: string): string[] {
    const value = params[name];
    return value ? (Array.isArray(value) ? value : [value]) : [];
  }
  function one<T extends string>(
    name: string,
    choices: readonly T[],
    fallback: T,
  ): T {
    const items = values(name);
    if (!items.length) return fallback;
    if (items.length === 1 && choices.includes(items[0] as T))
      return items[0] as T;
    errors.push(`无效的作用条件 ${name} · ${items.join(", ")}`);
    return fallback;
  }
  function many<T extends string>(name: string, choices: readonly T[]): T[] {
    const items = values(name);
    const invalid = items.filter((item) => !choices.includes(item as T));
    if (invalid.length)
      errors.push(`无效的作用条件 ${name} · ${invalid.join(", ")}`);
    return choices.filter((item) => items.includes(item));
  }
  const roles = many("purpose", ROLE_KEYS);
  const paths = many("path", PATH_KEYS);
  const tags = many("tag", [...TAG_BY_ID.keys()]).map((id) =>
    TAG_BY_ID.get(id)!,
  );
  const primary = one("primary", ["0", "1"] as const, "0") === "1";
  const scope = one(
    "scope",
    ["base", "scepter", "shard", "both", "upgraded"] as const,
    "base",
  );
  const match = one("match", ["any", "all", "cast"] as const, "any");
  const recipient = one(
    "target",
    ["", ...(Object.keys(RECIPIENTS) as Recipient[])] as const,
    "",
  );
  if (recipient && match !== "cast")
    errors.push("指定目标时请选择一次施放同时生效。");
  const metric = one("metric", ["", ...METRIC_KEYS] as const, "");
  const level = one("level", ["1", "2", "3", "4", "max"] as const, "max");
  const facet = values("facet");
  if (
    facet.length > 1 ||
    (facet.length && !/^[a-z0-9_]{1,128}$/u.test(facet[0]))
  )
    errors.push("命石条件无效。");
  if (metric && scope !== "base")
    errors.push("强度榜仅支持基础配置，请先切换到基础配置。");
  if (
    !roles.length &&
    !paths.length &&
    !tags.length &&
    !primary &&
    scope === DEFAULT_PURPOSE.scope &&
    match === DEFAULT_PURPOSE.match &&
    !metric &&
    !facet.length &&
    level === "max"
  )
    return undefined;
  return {
    roles,
    paths,
    tags,
    primary,
    scope,
    match,
    ...(recipient ? { recipient } : {}),
    ...(facet.length ? { facet: facet[0] } : {}),
    ...(metric ? { metric } : {}),
    level: level === "max" ? level : (Number(level) as 1 | 2 | 3 | 4),
  };
}

export function writePurposeQuery(
  query: URLSearchParams,
  filter?: PurposeFilter,
) {
  if (!filter) return;
  for (const key of ROLE_KEYS)
    if (filter.roles.includes(key)) query.append("purpose", key);
  for (const id of filter.tags.map((key) => PURPOSE_TAGS[key].id).sort())
    query.append("tag", id);
  for (const key of PATH_KEYS)
    if (filter.paths.includes(key)) query.append("path", key);
  if (filter.primary) query.set("primary", "1");
  if (filter.match !== "any") query.set("match", filter.match);
  if (filter.recipient) query.set("target", filter.recipient);
  if (filter.scope !== "base") query.set("scope", filter.scope);
  if (filter.facet) query.set("facet", filter.facet);
  if (filter.metric) query.set("metric", filter.metric);
  if (filter.level !== "max") query.set("level", String(filter.level));
}
