import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import update from "@/data/patch-notes/7.42a.manifest.json";
import { supportsValueEffects } from "@/domain/attribute-rules";
import { adaptInventory } from "@/importers/dota-vpk/inventory-adapter";
import { adaptItems } from "@/importers/dota-vpk/item-adapter";
import {
  emptyInventory,
  updateInventory,
  projectInventory,
} from "@/domain/hero-inventory";
import {
  abilityValueEffects,
  abilityValueRule,
  type ValueBuild,
} from "@/presentation/ability-value-effects";
import { heroAbilityRules } from "@/presentation/ability-levels";
import { valueBounds } from "@/presentation/value-bounds";
import type { TooltipAbility } from "@/presentation/dota";
import type { HeroTalent, FlatHeroStat } from "@/domain/hero-build";

const commit = update.source_commit;
const ability: TooltipAbility = {
  internal_name: "earthshaker_fissure",
  display_name: "Fissure",
  description: null,
  max_level: 4,
  behavior: ["DOTA_ABILITY_BEHAVIOR_POINT"],
  damage_type: "DAMAGE_TYPE_MAGICAL",
  cast_range: "0",
  mana_cost: "115 120 125 130",
  values: [
    {
      value_key: "AbilityCastRange",
      level_values: ["1600"],
      modifiers: [{ key: "special_bonus_unique_earthshaker_3", value: "+200" }],
    },
    {
      value_key: "AbilityCooldown",
      level_values: ["18", "17", "16", "15"],
      modifiers: [{ key: "special_bonus_shard", value: "-2" }],
    },
    { value_key: "fissure_damage", level_values: ["100", "160", "220", "280"] },
  ],
};
const talent: HeroTalent = {
  id: "special_bonus_unique_earthshaker_3",
  level: 15,
  side: 0,
  name: "Range",
  effects: [],
  coverage: "ability",
};
const base: ValueBuild = {
  commit,
  upgrades: { scepter: false, shard: false },
  talents: [talent],
  selected: [],
  sources: [],
};
const item = (stat: FlatHeroStat, amount: number) => ({
  id: stat + amount,
  name: stat,
  modifiers: [{ kind: "flat" as const, stat, amount }],
});
const raw = `"DOTAAbilities" {
"item_aether_lens" {"ItemCost" "2000" "AbilityValues" { "cast_range_bonus" "200" }}
"item_octarine_core" {"ItemCost" "4000" "AbilityValues" { "bonus_cooldown" "20" }}
"item_rapier" {"ItemCost" "5000" "AbilityValues" { "bonus_spell_amp" "25" "bonus_damage" "100" }}
"item_aghanims_shard" {"ItemCost" "1400"}
"item_bracer" {"ItemCost" "500" "AbilityValues" { "bonus_strength" "5" }}
"item_vitality_booster" {"ItemCost" "1000" "AbilityValues" { "bonus_health" "110" }}
}`;
const catalog = adaptInventory(adaptItems(raw, {}, {}), {
  commit,
  repository: "test",
  clientVersion: "7028",
  path: "scripts/npc/items.txt",
});
const ctx = {
  catalog,
  attackType: "melee",
  rules: heroAbilityRules([ability]),
  abilities: [ability],
  talents: [talent],
};

it("requires exact review for every gameplay manifest before projecting a new release", () => {
  const dir = "src/data/patch-notes";
  for (const file of readdirSync(dir).filter((s) =>
    s.endsWith(".manifest.json"),
  )) {
    const manifest = JSON.parse(readFileSync(dir + "/" + file, "utf8"));
    expect(supportsValueEffects(manifest.source_commit), file).toBe(true);
  }
  expect(supportsValueEffects("7028")).toBe(false);
  expect(
    abilityValueEffects(ability, "AbilityCastRange", {
      ...base,
      commit: "other",
      sources: [item("castRangeBonus", 200)],
    }),
  ).toMatchObject({ supported: false, values: [1600] });
});
it("applies flat and percentage effects once after the selected talent and upgrade", () => {
  const build = {
    ...base,
    upgrades: { scepter: false, shard: true },
    selected: [talent.id],
    sources: [
      item("castRangeBonus", 200),
      item("castRangePercent", -30),
      item("cooldownReduction", 20),
      item("cooldownReduction", 10),
      item("manaCostReduction", 25),
      item("manaCostReduction", 20),
    ],
  };
  const range = abilityValueEffects(ability, "abilitycastrange", build);
  expect(range.steps.map((s) => s.values)).toEqual([[1800], [2000], [1400]]);
  expect(abilityValueEffects(ability, "AbilityCooldown", build).values).toEqual(
    [11.52, 10.8, 10.08, 9.36],
  );
  expect(abilityValueEffects(ability, "AbilityManaCost", build).values).toEqual(
    [69, 72, 75, 78],
  );
  expect(ability.values[0].level_values).toEqual(["1600"]);
});
it("respects metadata opt-outs, no-target range, independent area and spell modifiers", () => {
  const source = {
    ...ability,
    behavior: ["NO_TARGET"],
    values: [
      ...ability.values,
      {
        value_key: "damage",
        level_values: ["30"],
        modifiers: [{ key: "CalculateSpellDamageTooltip", value: "0" }],
      },
      {
        value_key: "radius",
        level_values: ["200"],
        modifiers: [{ key: "affected_by_aoe_increase", value: "1" }],
      },
    ],
  };
  const build = {
    ...base,
    sources: [
      item("spellAreaBonus", 40),
      item("spellArea", 10),
      item("spellAmplification", 10),
      item("outgoingDamage", 20),
    ],
  };
  expect(abilityValueRule(source, "abilitycastrange")).toBe("parameter");
  expect(abilityValueEffects(source, "damage", build).values).toEqual([30]);
  expect(abilityValueEffects(source, "radius", build).values).toEqual([264]);
  expect(abilityValueEffects(source, "fissure_damage", build).values?.[0]).toBe(
    132,
  );
});
it("finds playable ranks, upgrade and talent gates and never stacks a unique bonus", () => {
  const range = valueBounds(
    { source: ability, field: "AbilityCastRange" },
    ctx,
  )!;
  expect(range.low).toMatchObject({ level: 1, value: 1600 });
  expect(range.high).toMatchObject({
    level: 15,
    value: 2000,
    talents: [talent],
  });
  expect(range.high.inventory.projection.equipped).toHaveLength(1);
  const cooldown = valueBounds(
    { source: ability, field: "AbilityCooldown" },
    ctx,
  )!;
  expect(cooldown.low).toMatchObject({
    level: 7,
    value: 10.4,
    skills: [{ rank: 4 }],
  });
  expect(cooldown.high).toMatchObject({ level: 1, value: 18 });
  expect(
    valueBounds({ source: ability, field: "fissure_damage" }, ctx)?.high.value,
  ).toBe(350);
});
it("uses all six slots, compares derived stats and reproduces each bound via the reducer", () => {
  const hero = { base_health: 100, base_strength: 10, strength_gain: 2 };
  const range = valueBounds({ hero, stat: "health" }, ctx)!;
  expect(range.low).toMatchObject({ level: 1, value: 300 });
  expect(range.high).toMatchObject({ level: 30, value: 2120 });
  const replay = range.high.inventory.state.slots.reduce(
    (s, slot, index) =>
      slot
        ? updateInventory(
            s,
            { type: "equip", item: slot.item, slot: index },
            catalog,
          )
        : s,
    emptyInventory(),
  );
  expect(projectInventory(replay, catalog, "melee").modifiers).toEqual(
    range.high.inventory.projection.modifiers,
  );
  expect(replay.slots.filter(Boolean)).toHaveLength(6);
});

it("compares status ranks and mutually exclusive providers with the full build", () => {
  const status = (id: string, group: string, amounts: number[]) => {
    const levels = amounts.map((amount) => ({
      duration: null,
      effects: [
        {
          kind: "flat" as const,
          stat: "castRangePercent" as const,
          amount,
          field: "reduction",
        },
      ],
    }));
    return {
      ...catalog.statuses[0],
      id,
      name: id,
      group,
      upgrade: undefined,
      levels,
      effects: levels[0].effects,
    };
  };
  const statuses = [
    status("a", "first", [-10, -30]),
    status("b", "first", [-20]),
    status("c", "second", [-40]),
  ];
  const data = { ...catalog, statuses };
  const result = valueBounds(
    { source: ability, field: "AbilityCastRange" },
    { ...ctx, catalog: data },
  )!;
  expect(result.low).toMatchObject({
    value: 480,
    level: 1,
    inventory: { state: { statuses: ["a", "c"], statusLevels: { a: 2 } } },
  });
  expect(result.high).toMatchObject({
    value: 2000,
    level: 15,
    inventory: { state: { statuses: [] } },
  });
});
