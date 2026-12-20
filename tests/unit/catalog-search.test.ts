import { describe, expect, it } from "vitest";
import { createSearchIndex } from "@/domain/search";
import { ABILITY_ALIASES, HERO_ALIASES } from "@/domain/search/aliases";

describe("player search vocabulary", () => {
  const heroes = createSearchIndex([
    {
      id: "antimage",
      names: ["敌法师", "Anti-Mage"],
      aliases: HERO_ALIASES.antimage,
    },
    {
      id: "drow",
      names: ["卓尔游侠", "Drow Ranger"],
      aliases: HERO_ALIASES.drow_ranger,
    },
    {
      id: "ogre",
      names: ["食人魔魔法师", "Ogre Magi"],
      aliases: HERO_ALIASES.ogre_magi,
    },
    {
      id: "doom",
      names: ["末日使者", "Doom"],
      aliases: HERO_ALIASES.doom_bringer,
    },
    {
      id: "earth",
      names: ["撼地者", "Earthshaker"],
      aliases: HERO_ALIASES.earthshaker,
    },
    {
      id: "ember",
      names: ["灰烬之灵", "Ember Spirit"],
      aliases: HERO_ALIASES.ember_spirit,
    },
  ]);
  it("matches Chinese, English, joined/spaced/tonal pinyin, initials and aliases", () => {
    for (const q of [
      "敌法",
      "ANTI-MAGE",
      "Ａｎｔｉ Ｍａｇｅ",
      "difashi",
      "di fa shi",
      "dí fǎ shī",
      "dfs",
      "magina",
      "am",
      "玛吉纳",
      "majina",
      "mjn",
    ])
      expect(heroes.search(q), q).toContain("antimage");
    for (const q of ["小黑", "xiaohei", "xh", "Traxex"])
      expect(heroes.search(q), q).toContain("drow");
    for (const q of ["蓝胖", "lanpang", "lp"])
      expect(heroes.search(q), q).toContain("ogre");
    expect(heroes.search("末日")).toEqual(["doom"]);
    expect(heroes.search("ES")).toEqual(["earth", "ember"]);
    expect(heroes.search("no-such-hero")).toEqual([]);
    expect(heroes.search("%")).toEqual([]);
    expect(heroes.search("_")).toEqual([]);
    expect(heroes.search("  ")).toHaveLength(6);
  });
  it("matches skill names and owner-qualified queries without searching descriptions", () => {
    const skills = createSearchIndex([
      {
        id: "blink",
        names: ["闪烁", "Blink"],
        aliases: ABILITY_ALIASES.antimage_blink,
        context: ["敌法师", "Anti-Mage", ...HERO_ALIASES.antimage],
      },
      {
        id: "hook",
        names: ["肉钩", "Meat Hook"],
        aliases: ABILITY_ALIASES.pudge_meat_hook,
        context: ["帕吉", "Pudge", ...HERO_ALIASES.pudge],
      },
      { id: "ravage", names: ["毁灭", "Ravage"] },
    ]);
    for (const q of [
      "闪烁",
      "Blink",
      "shanshuo",
      "ss",
      "闪现",
      "am blink",
      "敌法 闪烁",
      "dfs ss",
    ])
      expect(skills.search(q), q).toEqual(["blink"]);
    for (const q of ["钩子", "gouzi", "gz", "屠夫 hook"])
      expect(skills.search(q), q).toEqual(["hook"]);
    expect(skills.search("虚构技能说明")).toEqual([]);
  });
});

import { exactAbilityMatches } from "@/domain/search/query";
import {
  columnMatcher,
  matchesColumn,
  searchCatalogRows,
  parseStatFilters,
} from "@/domain/search/catalog";
import { attributeSlice } from "@/server/services/attribute-catalog";

it("ranks bilingual exact abilities ahead of their talents", () => {
  const docs = createSearchIndex([
    {
      id: "talent",
      names: ["闪烁冷却", "Blink Cooldown"],
      context: ["AM", "敌法师"],
    },
    { id: "blink", names: ["闪烁", "Blink"], context: ["AM", "敌法师"] },
  ]);
  for (const q of ["am blink", "敌法 闪烁"]) {
    expect(docs.search(q)).toHaveLength(2);
    expect(exactAbilityMatches(docs.documents, q)).toEqual(["blink"]);
  }
});
it("keeps item identity, recipes and stat filters distinct", () => {
  const item = {
    internalName: "item_black_king_bar",
    zhName: "黑皇杖",
    enName: "Black King Bar",
    searchText: "黑皇杖",
  };
  const rows = [
    {
      ...item,
      internalName: "item_recipe_black_king_bar",
      zhName: "黑皇杖图纸",
    },
    item,
  ];
  expect(searchCatalogRows(rows, "ＢＫＢ", "item")).toEqual([item]);
  expect(searchCatalogRows(rows, "黑皇杖", "item")).toEqual([item, rows[0]]);
  expect(searchCatalogRows(rows, "bkb", "unit")).toEqual([]);
  const columns = [
    { key: "growth", name: "力量每级成长", detail: "strength_gain" },
    { key: "speed", name: "移动速度" },
  ];
  for (const term of ["力量成长", "力量 成长", "力量每级成长", "strength_gain"])
    expect(matchesColumn(term, columns[0])).toBe(true);
  expect(matchesColumn("力量成长", { name: "力量" })).toBe(false);
  expect(columns.filter(columnMatcher("  力量成长  strength_gain "))).toEqual([
    columns[0],
  ]);
  expect(columns.filter(columnMatcher("strength 速度"))).toEqual([]);
  expect(columns.filter(columnMatcher("　 "))).toEqual(columns);
  expect(
    columnMatcher("  ")({
      get name(): string {
        throw new Error("Empty searches must not read option text");
      },
    }),
  ).toBe(true);
  const rules = parseStatFilters("力量成长>=3，移速>=300", columns)!;
  expect(rules.map((rule, i) => rule.accept([3, 299][i]))).toEqual([
    true,
    false,
  ]);
  expect(parseStatFilters("unknown>1", columns)).toBeNull();
});
it("explains attribute matches without shipping the entire owner index", () => {
  const base = {
    id: "cooldown",
    zh: "冷却",
    en: "Cooldown",
    summary: "",
    owner: "",
    count: 1,
    kinds: [],
    searchText: "冷却 贪魔力量",
    searchFields: { phonetic: [], enums: [], owners: ["贪魔力量"] },
  };
  const entries = [base, { ...base, id: "strength", zh: "力量" }];
  const query = { q: "力量", scope: "common" as const };
  const result = attributeSlice(entries, "v", query).items;
  expect(result.map((e) => e.match?.kind)).toEqual(["exact", "owner"]);
  expect(result[1].match?.value).toBe("贪魔力量");
  expect(result[1]).not.toHaveProperty("searchFields");
  expect(
    attributeSlice(entries, "v", { ...query, namesOnly: true }).total,
  ).toBe(1);
});
