import { describe, expect, it } from "vitest";
import {
  DEFAULT_PURPOSE,
  type PurposeFilter,
} from "@/domain/ability-purpose/filter";
import type { ActivePurpose } from "@/domain/ability-purpose/model";
import { ROLE_KEYS, type PurposeRole } from "@/domain/ability-purpose/taxonomy";
import {
  buildAttributeEntries,
  type AttributeRelation,
} from "@/domain/attributes";
import {
  abilityTablePlan,
  abilityComparisonColumns,
  statKey,
  prioritizeAbilityColumns,
  damageTypeColumn,
} from "@/presentation/ability-table-columns";
import {
  buildCatalogAttributeMatrix,
  catalogAttributeColumnKey,
  type CatalogAttributeValues,
} from "@/presentation/catalog-table-columns";
import {
  catalogNumericValue,
  sortCatalogRows,
} from "@/presentation/catalog-table";
import { addAbilityTableValues } from "@/server/services/ability-table-values";
import { isPercentageValue } from "@/presentation/dota";

const plan = (filter: Partial<PurposeFilter>) =>
  abilityTablePlan({ ...DEFAULT_PURPOSE, ...filter });
const range = catalogAttributeColumnKey("cast-range", "AbilityCastRange");

describe("purpose-aware skill columns", () => {
  it("puts role values next to the ability and leaves contextual fields at the end", () => {
    const first: Record<PurposeRole, string> = {
      damage: "damage",
      disable: "control",
      protect: "heal",
      mobility: "movement",
      intel: "vision",
      forces: "count",
      empower: "attack",
      growth: "growth",
    };
    for (const role of ROLE_KEYS) {
      const { defaults, profile } = plan({ roles: [role] });
      expect(profile).toBe(role);
      expect(defaults.slice(0, 2)).toEqual(["entity", "calc:" + role]);
      expect(
        defaults.filter((key) => !key.startsWith("calc:")).slice(0, 3),
      ).toEqual(
        role === "damage"
          ? ["entity", "purpose", "effect:damage"]
          : ["entity", "effect:" + first[role], "purpose"],
      );
      expect(defaults.slice(-5)).toEqual([
        "owners",
        "category",
        "behavior",
        "upgrades",
        "description",
      ]);
      expect(defaults).toEqual([...new Set(defaults)]);
      for (const key of defaults.filter((k) => k.startsWith("effect:")))
        expect(abilityComparisonColumns.some((c) => c.key === key)).toBe(true);
    }
    expect(plan({ roles: ["damage"] }).defaults).toEqual(
      expect.arrayContaining([
        damageTypeColumn,
        range,
        "effect:dps",
        "effect:radius",
        "AbilityCooldown",
        "AbilityManaCost",
      ]),
    );
    expect(plan({}).defaults.slice(0, 5)).toEqual([
      "entity",
      "category",
      "effect:primary",
      "purpose",
      "calc:primary",
    ]);
    expect(plan({}).profile).toBe("");
    expect(plan({}).defaults).not.toContain(range);
  });
  it("interleaves roles, deduplicates shared keys and makes filter order immaterial", () => {
    const multi = plan({ roles: ["disable", "damage"] });
    expect(multi).toEqual(
      plan({
        roles: ["damage", "disable"],
        primary: true,
        match: "all",
        scope: "upgraded",
      }),
    );
    expect(multi.defaults.slice(0, 11)).toEqual([
      "entity",
      "calc:damage",
      "calc:disable",
      "calc:dps",
      "calc:effectiveDps",
      "calc:totalDamage",
      "purpose",
      "effect:damage",
      "effect:control",
      "effect:dps",
      "effect:slow",
    ]);
    expect(multi.defaults.filter((k) => k === range)).toHaveLength(1);
    expect(multi.profile).toBe("damage+disable");
    expect(plan({ roles: ROLE_KEYS }).defaults).toEqual([
      ...new Set(plan({ roles: ROLE_KEYS }).defaults),
    ]);
  });
  it("recognizes explicit effects and keeps ranked values ahead of ordinary fields", () => {
    expect(plan({ tags: ["dot"] }).defaults.slice(1, 4)).toEqual([
      "effect:dps",
      "purpose",
      "effect:duration",
    ]);
    expect(plan({ tags: ["barrier"] }).defaults[1]).toBe("effect:shield");
    expect(plan({ tags: ["blink"] }).defaults[1]).toBe(range);
    expect(plan({ paths: ["scout"] }).defaults.slice(1, 3)).toEqual([
      "calc:intel",
      "effect:vision",
    ]);
    expect(plan({ paths: ["save"] }).defaults.slice(1, 3)).toEqual([
      "calc:protect",
      "effect:heal",
    ]);
    expect(plan({ metric: "stunMana" }).defaults.slice(0, 5)).toEqual([
      "entity",
      "strength",
      "effect:stun",
      "purpose",
      "AbilityManaCost",
    ]);
    expect(plan({ metric: "stunCooldown" }).defaults[4]).toBe(
      "AbilityCooldown",
    );
    expect(
      plan({ metric: "root", tags: ["area"] }).defaults.slice(1, 3),
    ).toEqual(["strength", "effect:root"]);
    expect(plan({ tags: ["root"] }).defaults).not.toContain("effect:control");
    const stun = plan({ metric: "stun", tags: ["area"] }).defaults;
    expect(stun.slice(4, 8)).toEqual([
      "effect:radius",
      range,
      "AbilityCooldown",
      "AbilityManaCost",
    ]);
    expect(stun.indexOf("effect:weaken")).toBeGreaterThan(
      stun.indexOf("AbilityManaCost"),
    );
    expect(plan({ metric: "structure" }).defaults[2]).toBe("effect:damage");
    for (const context of [
      plan({ metric: "structure" }),
      plan({ paths: ["siege"] }),
    ]) {
      expect(context.defaults.some((key) => key.startsWith("calc:"))).toBe(
        false,
      );
      expect(context.profile).not.toBe(plan({ roles: ["damage"] }).profile);
    }
  });
  it("keeps custom settings scoped to roles and the focused measurements", () => {
    const root = plan({ tags: ["root"] });
    expect(root.profile).not.toBe(plan({ roles: ["disable"] }).profile);
    expect(root.profile).not.toBe(plan({ metric: "stun" }).profile);
    expect(root.profile).toBe(plan({ metric: "root" }).profile);
    expect(plan({ tags: ["area", "stun"] }).profile).toBe(
      plan({ tags: ["stun", "area"], metric: "stunMana" }).profile,
    );
    expect(plan({ tags: ["area"] }).profile).not.toBe(plan({}).profile);
  });
  it("keeps hidden recommendations and raw fields available in the chooser", () => {
    const columns = [
      "unrelated",
      "effect:dps",
      "effect:damage",
      "entity",
      "other",
    ].map((key) => ({ key }));
    expect(
      prioritizeAbilityColumns(
        columns,
        ["entity", "effect:damage", "old"],
        ["entity", "effect:dps"],
      ).map((c) => c.key),
    ).toEqual(["entity", "effect:damage", "effect:dps", "unrelated", "other"]);
  });
});

const skill: ActivePurpose = {
  status: "active",
  main: "damage",
  tags: ["hit", "dot", "slow", "root"],
};
function source(
  field: string,
  label: string,
  value: string,
  owner = "spell",
): AttributeRelation {
  return {
    attributeId: "ability~" + owner + "~" + field,
    kind: "ability",
    field,
    owner,
    zh: owner,
    en: owner,
    href: "/abilities/" + owner,
    labelZh: label,
    labelEn: field,
    value,
    descriptionZh: "",
    descriptionEn: "",
    sourcePath: "fixture",
  };
}
function project(
  rows: AttributeRelation[],
  purpose = skill,
  selected = abilityComparisonColumns.map((c) => c.key),
) {
  const entries = buildAttributeEntries(rows);
  const values: CatalogAttributeValues["values"] = {};
  addAbilityTableValues(
    entries,
    new Map([["spell", purpose]]),
    new Set(selected),
    values,
  );
  return values;
}

describe("ability comparison parameters", () => {
  it("separates hits and per-second values, drops inherited zeroes and retains original references", () => {
    const values = project(
      [
        source("AbilityDamage", "未命名参数", "0 / 0 / 0 / 0"),
        source("damage", "每秒伤害", "10 / 15 / 20 / 25"),
        source("pull_damage", "拉拽伤害", "60 / 90 / 120 / 150"),
        source("damage", "伤害", "999", "unrelated"),
        source("charge", "伤害", "未提供"),
        source("radius", "作用范围", "425 / 475 / 525 / 575"),
      ],
      skill,
      ["effect:damage", "effect:dps"],
    );
    expect(Object.keys(values)).toEqual(["spell"]);
    expect(Object.keys(values.spell).sort()).toEqual([
      "effect:damage",
      "effect:dps",
    ]);
    expect(values.spell["effect:damage"]).toEqual({
      parts: [
        {
          attributeId: "ability~spell~pull_damage",
          field: "pull_damage",
          zh: "拉拽伤害",
          en: "pull_damage",
          value: "60 / 90 / 120 / 150",
        },
      ],
    });
    expect(values.spell["effect:dps"]).toMatchObject({
      parts: [{ field: "damage", value: "10 / 15 / 20 / 25" }],
    });
    expect(
      project([
        source("AbilityDamage", "未命名参数", "0 / 0"),
        source("AbilityDuration", "未命名参数", "0"),
      ]),
    ).toEqual({});
    expect(
      project([source("special", "伤害", "0")]).spell["effect:damage"],
    ).toMatchObject({ parts: [{ value: "0" }] });
  });
  it("keeps an attack bonus out of the other bonuses column for the same role", () => {
    const row = project(
      [
        source("bonus_damage_per_instance", "每级攻击力", "2 / 4 / 6"),
        source("intelligence_bonus", "每级获得智力加成", "1"),
      ],
      { status: "active", main: "empower", tags: ["attack"] },
    ).spell;
    expect(row["effect:attack"]).toMatchObject({
      parts: [{ field: "bonus_damage_per_instance" }],
    });
    expect(row["effect:buff"]).toMatchObject({
      parts: [{ field: "intelligence_bonus" }],
    });
  });
  it("uses the verified event first and counts a shared root field only once", () => {
    const root = project(
      [
        source("ensnare_duration", "控制持续时间", "1 / 1.5 / 2 / 2.5"),
        source("slow_duration", "减速持续时间", "5"),
        source("stun_duration", "眩晕时间", "0"),
      ],
      {
        ...skill,
        main: "disable",
        strength: {
          root: {
            field: "ensnare_duration",
            hit: "root",
            values: [1, 1.5, 2, 2.5],
          },
        },
      },
    ).spell;
    expect(root["effect:control"]).toMatchObject({
      parts: [{ field: "ensnare_duration" }, { field: "slow_duration" }],
    });
    expect(root["effect:primary"]).toEqual(root["effect:root"]);
    expect(root["effect:stun"]).toBeUndefined();
  });
  it("distinguishes percentages and absolute values, including context-specific columns", () => {
    const percent = {
      ...source("bonus_damage", "额外伤害", "10 / 20"),
      displayPercent: true as const,
    };
    expect(
      isPercentageValue(
        { value_key: "slow_pct", level_values: [] },
        "%移动速度减缓：",
      ),
    ).toBe(true);
    const result = project([
      percent,
      source("damage", "伤害", "10 / 20"),
    ]).spell;
    expect(result["effect:scaling"]).toMatchObject({
      parts: [{ value: "10 / 20%" }],
    });
    expect(result["effect:damage"]).toMatchObject({
      parts: [{ value: "10 / 20" }],
    });
    const blink = project(
      [source("AbilityCastRange", "未命名参数", "875 / 950")],
      { status: "active", main: "mobility", tags: ["blink"] },
    ).spell;
    expect(blink["effect:primary"]).toMatchObject({
      parts: [{ zh: "施法距离", value: "875 / 950" }],
    });
    expect(blink["effect:distance"]).toBeUndefined();
    const control = project([source("range", "距离", "600")], {
      status: "active",
      main: "mobility",
      tags: ["haste"],
    });
    expect(control.spell?.["effect:distance"]).toBeUndefined();
  });
  it("keeps coefficients, fixed hits and per-second effects in their own columns", () => {
    const row = project([
      source("damage", "火箭伤害", "8 / 12 / 16 / 20"),
      source("ratio", "每点缺失魔法造成伤害", "1.2"),
      source("dot", "每秒烧灼", "35"),
      source("shield", "单层护盾数值", "30"),
    ]).spell;
    expect(row["effect:damage"]).toMatchObject({
      parts: [{ field: "damage" }],
    });
    expect(row["effect:scaling"]).toMatchObject({ parts: [{ value: "1.2" }] });
    expect(row["effect:dps"]).toMatchObject({ parts: [{ value: "35" }] });
    expect(row["effect:shield"]).toBeUndefined();
  });
  it("requires the same owner, purpose and a live parameter in the description", () => {
    const owner = "pudge_innate_graft_flesh";
    const field = "flesh_heap_strength_buff_amount";
    const row = source(field, "未命名参数", "2", owner);
    const data = (r: AttributeRelation, p: ActivePurpose) => {
      const values: CatalogAttributeValues["values"] = {};
      addAbilityTableValues(
        buildAttributeEntries([r]),
        new Map([[r.owner, p]]),
        new Set(["effect:growth"]),
        values,
      );
      return values;
    };
    const growth: ActivePurpose = {
      status: "active",
      main: "growth",
      tags: ["permanent"],
    };
    const linked = { ...row, inAbilityDescription: true as const };
    expect(data(row, growth)).toEqual({});
    expect(data({ ...linked, owner: "other" }, growth)).toEqual({});
    expect(data(linked, skill)).toEqual({});
    expect(data(linked, growth)[owner]["effect:growth"]).toMatchObject({
      parts: [{ field, zh: "每层额外力量", value: "2" }],
    });
  });
  it("only treats an ability duration as a stun for the reviewed owner and effect", () => {
    const actual = source(
      "AbilityDuration",
      "持续时间",
      "1 / 1.1 / 1.2 / 1.3",
      "earthshaker_aftershock",
    );
    const other = { ...actual, owner: "different" };
    const stun: ActivePurpose = {
      status: "active",
      main: "disable",
      tags: ["stun"],
    };
    const values: CatalogAttributeValues["values"] = {};
    addAbilityTableValues(
      buildAttributeEntries([actual, other]),
      new Map([
        [actual.owner, stun],
        [other.owner, stun],
      ]),
      new Set(["effect:control", "effect:stun", "effect:duration"]),
      values,
    );
    expect(values[actual.owner]["effect:control"]).toMatchObject({
      parts: [{ field: "AbilityDuration", zh: "眩晕时间" }],
    });
    expect(values[actual.owner]["effect:duration"]).toBeUndefined();
    expect(values[other.owner]["effect:stun"]).toBeUndefined();
    expect(values[other.owner]["effect:duration"]).toMatchObject({
      parts: [{ field: "AbilityDuration" }],
    });
  });
  it("keeps raw fields even when the comparison is absent and restores canonical headings", () => {
    const row = {
      ...source("AbilityCastRange", "未命名参数", "0"),
      attributeId: "cast-range",
      labelEn: "Unnamed parameter",
    };
    const original = buildCatalogAttributeMatrix(
      buildAttributeEntries([row]),
      "ability",
    );
    expect(original.columns[0]).toMatchObject({ key: range, zh: "施法距离" });
    expect(original.values.spell[range]).toEqual(["0"]);
    expect(project([row], skill, [range])).toEqual({});
    expect(statKey("damage")).not.toBe(
      catalogAttributeColumnKey("damage", "AbilityDamage"),
    );
  });
  it("sorts like units by unrounded level values and places absent values last", () => {
    const rows = [
      ["time", "2.75"],
      ["time", "2.5"],
      ["armor", "10"],
      ["missing", null],
    ] as const;
    for (const direction of ["asc", "desc"] as const) {
      const sorted = sortCatalogRows(
        rows,
        (r) => catalogNumericValue(r[1]),
        direction,
        "en",
        (r) => r[0],
      );
      expect(sorted.map((r) => r[1])).toEqual(
        direction === "asc"
          ? ["10", "2.5", "2.75", null]
          : ["2.75", "2.5", "10", null],
      );
    }
  });
});
