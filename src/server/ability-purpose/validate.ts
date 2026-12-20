import type { PurposeIndex } from "@/data/ability-purposes/definitions";
import {
  conditionMet,
  legalConfigurations,
  resolveEffects,
  type ActivePurpose,
  type Requirement,
} from "@/domain/ability-purpose/model";
import {
  PURPOSE_TAGS,
  type PurposeTag,
} from "@/domain/ability-purpose/taxonomy";
import type { EntityVersionSnapshot } from "@/domain/entity-version-diff";

import { METRIC_TAGS } from "@/domain/ability-purpose/strength";
type Raw = Record<string, unknown>;

function checkMetrics(
  entry: ActivePurpose,
  fields: Raw,
  raw: Raw | undefined,
  fail: (message: string) => void,
) {
  if (!entry.strength) return;
  const values = Object.values((fields.values ?? {}) as Record<string, Raw>);
  const read = (field: string) =>
    values.find((row) => row.value_key === field)?.scalar_value ??
    raw?.[field] ??
    fields[
      (
        {
          AbilityManaCost: "mana_cost",
          AbilityCooldown: "cooldown",
          AbilityDamage: "damage",
        } as Record<string, string>
      )[field]
    ];
  const same = (expected: readonly number[], field: string) => {
    const source = read(field);
    if (typeof source !== "string" || !source.trim()) return false;
    const numbers = source.trim().split(/\s+/u).map(Number);
    return (
      (numbers.length === 1 || expected.length === numbers.length) &&
      expected.every(
        (n, i) =>
          Number.isFinite(n) && n === numbers[numbers.length === 1 ? 0 : i],
      )
    );
  };
  for (const [key, input] of Object.entries(entry.strength)) {
    const tag = METRIC_TAGS[key as keyof typeof METRIC_TAGS];
    if (
      !entry.tags.includes(tag) ||
      (key === "structure" && !entry.buildings?.includes("direct"))
    )
      fail(`${key} 缺少对应的基础效果`);
    const length = fields.max_level ?? (fields.is_ultimate ? 3 : 4);
    if (
      !input.hit.trim() ||
      input.values.length !== length ||
      !same(input.values, input.field)
    )
      fail(`${key} 的等级或数值与 ${input.field} 不一致`);
    if (
      input.mana &&
      (input.mana.length !== length || !same(input.mana, "AbilityManaCost"))
    )
      fail("魔法消耗变化");
    if (
      input.cooldown &&
      (input.cooldown.length !== length ||
        !same(input.cooldown, "AbilityCooldown"))
    )
      fail("冷却时间变化");
    if (
      key === "structure" &&
      (input.buildingPct == null ||
        !Number.isFinite(input.buildingPct) ||
        !entry.buildings?.includes("direct") ||
        (input.buildingField &&
          !same([input.buildingPct], input.buildingField)) ||
        (!input.buildingField && !input.buildingEvidence))
    )
      fail("建筑系数或依据待核");
  }
}

export function validatePurposeIndex(
  catalog: EntityVersionSnapshot,
  index: PurposeIndex,
): string[] {
  const issues: string[] = [];
  const definitions = new Map(
    catalog.groups.ability?.entities.map((row) => [row.key, row.fields]),
  );
  const raw = new Map(
    catalog.groups.source_structure?.entities
      .filter((row) => row.key.startsWith("ability:"))
      .map((row) => [row.key.split(":")[1], row.fields.raw as Raw]),
  );
  const loadouts = new Map<string, Set<number>>();
  const facets = new Map<number, Set<string>>();
  const talents = new Map<string, Set<number>>();
  const facetNames = new Map<string, string>();
  for (const { fields: f } of catalog.groups.facet?.entities ?? []) {
    if (f.deprecated !== false) continue;
    const hero = Number(f.hero_id);
    if (!facets.has(hero)) facets.set(hero, new Set());
    facets.get(hero)!.add(String(f.facet_key));
  }
  for (const { fields: f } of catalog.groups.relation?.entities ?? []) {
    if (f.relation_kind !== "loadout" && f.relation_kind !== "talent") continue;
    const name = String(f.ability_internal_name);
    const owners = f.relation_kind === "loadout" ? loadouts : talents;
    if (!owners.has(name)) owners.set(name, new Set());
    owners.get(name)!.add(Number(f.hero_id));
  }
  for (const [id, fields] of definitions) {
    if (
      (fields.catalog_status === "current" ||
        loadouts.has(id) ||
        talents.has(id)) &&
      !index.has(id)
    )
      issues.push(`${id} 缺少新版本的作用或资料状态`);
  }
  if (!definitions.size || !index.size) issues.push("目录或作用索引为空");
  for (const [id, entry] of index) {
    const fail = (text: string) => issues.push(`${id} · ${text}`);
    const def = definitions.get(id);
    if (!def && entry.status !== "retired") {
      fail("已无该定义");
      continue;
    }
    if (
      entry.status === "linked" &&
      index.get(entry.parent)?.status !== "active"
    )
      fail("附属操作失去本体");
    if (entry.status === "talent" && def?.definition_kind !== "talent")
      fail("天赋已被替换");
    if (entry.status !== "active" || !def) continue;
    if (!loadouts.has(id) && !entry.carrier) fail("失去栏位且未指定载体");
    if (PURPOSE_TAGS[entry.tags[0]]?.role !== entry.main)
      fail("主作用与首要效果不符");
    if (def.is_granted_by_shard && !entry.requires?.includes("shard"))
      fail("遗漏魔晶授予");
    if (def.is_granted_by_scepter && !entry.requires?.includes("scepter"))
      fail("遗漏神杖授予");
    const choices = new Set(
      [...(loadouts.get(id) ?? [])].flatMap((h) => [...(facets.get(h) ?? [])]),
    );
    if (
      entry.facets?.some((f) => !choices.has(f)) ||
      (entry.facets?.length ?? 0) !== choices.size ||
      new Set(entry.facets).size !== choices.size
    )
      fail("命石选项缺失或已停用");
    for (const key of entry.facets ?? []) {
      const label = entry.facetNames?.[key]?.trim();
      if (!label || (facetNames.has(key) && facetNames.get(key) !== label))
        fail(`命石名称缺失或冲突 ${key}`);
      else facetNames.set(key, label);
    }
    const conditions = [
      entry,
      ...(entry.branches ?? []),
      ...(entry.events ?? []),
    ];
    const keys = new Set<Requirement>();
    for (const condition of conditions) {
      const tags: readonly PurposeTag[] = condition.tags;
      if (
        new Set(tags).size !== tags.length ||
        tags.some((k) => !Object.hasOwn(PURPOSE_TAGS, k))
      )
        fail("标签重复或未登记");
      for (const key of [
        ...(condition.requires ?? []),
        ...(condition.excludes ?? []),
      ]) {
        keys.add(key);
        if (key.startsWith("talent:")) {
          const talent = key.slice(7);
          if (
            index.get(talent)?.status !== "talent" ||
            ![...(loadouts.get(id) ?? [])].some((h) =>
              talents.get(talent)?.has(h),
            )
          )
            fail(`天赋条件失效 ${talent}`);
        }
        if (key.startsWith("facet:") && !entry.facets?.includes(key.slice(6)))
          fail(`命石条件失效 ${key}`);
      }
    }
    if (keys.size > 12) {
      fail("条件过多，需拆分可独立判断的效果");
      continue;
    }
    const states = [...legalConfigurations(entry, "upgraded")];
    if (!states.length) fail("不存在合法配置");
    if (entry.needs) {
      const parent = index.get(entry.needs);
      if (
        parent?.status !== "active" ||
        states.some((state) => !conditionMet(parent, state))
      )
        fail(`前置技能失效 ${entry.needs}`);
    }
    for (const branch of entry.branches ?? []) {
      if (!states.some((state) => conditionMet(branch, state)))
        fail("分支无法触发");
    }
    for (const event of entry.events ?? []) {
      if (
        !states.some((state) => {
          const effect = resolveEffects(entry, state);
          return (
            effect &&
            conditionMet(event, state) &&
            event.tags.every((tag) => effect.tags.includes(tag)) &&
            (event.buildings ?? []).every((path) =>
              effect.buildings?.includes(path),
            ) &&
            (!event.wave || effect.wave)
          );
        })
      )
        fail("单次事件与有效分支不符");
    }
    checkMetrics(entry, def, raw.get(id), fail);
  }
  return issues;
}
