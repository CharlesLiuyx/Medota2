import { attributeRules } from "./attribute-rules";
import {
  emptyInventory,
  projectInventory,
  updateInventory,
  type HeroInventory,
  type InventoryCatalog,
  type InventoryEffect,
  type InventoryItem,
  type InventoryAction,
} from "./hero-inventory";

type Projection = ReturnType<typeof projectInventory>;
export type InventoryCandidate = {
  state: HeroInventory;
  projection: Projection;
};
type Point = { state: HeroInventory; vector: number[]; count: number };
type Filter = (effect: InventoryEffect) => boolean;

const cache = new WeakMap<
  InventoryCatalog,
  Map<string, InventoryCandidate[]>
>();
const variants = (item: InventoryItem) =>
  item.choices.length ? item.choices.map((c) => c.id) : [""];
const effectsOf = (item: InventoryItem) => [
  ...item.effects,
  ...item.choices.flatMap((c) => c.effects),
];
const independent = new Set([
  "evasion",
  "magicResistance",
  "cooldownReduction",
  "manaCostReduction",
]);

// The dimensions are inputs to the stat expressions, not final totals. Never
// merge points if a later item could replace one of their unique groups.
function prune(
  states: Iterable<HeroInventory>,
  catalog: InventoryCatalog,
  attack: string,
  filter: Filter,
  pending: Set<string>,
  keepSlots: boolean,
) {
  const rules = attributeRules(catalog.source.commit);
  const dimensions = new Map<string, number>();
  const buckets = new Map<string, Point[][]>();
  for (const state of states) {
    const projection = projectInventory(state, catalog, attack);
    const vector: number[] = [];
    const keys = [
      "scepter=" + projection.upgrades.scepter,
      "shard=" + projection.upgrades.shard,
    ];
    const count = keepSlots ? state.slots.filter(Boolean).length : 0;
    const add = (id: string, amount: number, multiplicative = false) => {
      const index = dimensions.get(id) ?? dimensions.size;
      dimensions.set(id, index);
      const prev = vector[index] ?? 0;
      vector[index] = multiplicative
        ? prev + (1 - prev / 100) * amount
        : prev + amount;
    };
    for (const m of projection.modifiers as InventoryEffect[]) {
      if (!filter(m)) continue;
      const id = m.kind + ":" + m.stat;
      if (m.group && pending.has(m.group))
        keys.push(m.group + ":" + id + "=" + m.amount);
      // Percentage modifiers on a potentially negative base cannot be
      // compared independently of that base.
      if (
        m.kind === "percent" &&
        ["armor", "healthRegen", "manaRegen"].includes(m.stat)
      )
        keys.push(id + "=" + m.amount);
      // Fold linear strength contributions into their actual expression inputs.
      if (
        rules &&
        id === "flat:strength" &&
        filter({ kind: "flat", stat: "health", amount: 1, field: "" })
      ) {
        add("flat:health", m.amount * rules.healthPerStrength);
        if (filter({ kind: "flat", stat: "healthRegen", amount: 1, field: "" }))
          add("flat:healthRegen", m.amount * rules.regenPerStrength);
      } else add(id, m.amount, independent.has(m.stat));
    }
    const signature = keys.sort().join("|");
    const point = { state, vector, count };
    const fronts = buckets.get(signature) ?? [[], []];
    buckets.set(signature, fronts);
    for (const [i, front] of fronts.entries()) {
      const dominates = (a: Point, b: Point) => {
        if (a.count > b.count) return false;
        for (let j = 0; j < dimensions.size; j++) {
          const diff = (a.vector[j] ?? 0) - (b.vector[j] ?? 0);
          if (i ? diff < 0 : diff > 0) return false;
        }
        return true;
      };
      if (front.some((old) => dominates(old, point))) continue;
      fronts[i] = front.filter((old) => !dominates(point, old));
      fronts[i].push(point);
    }
  }
  return [...new Set([...buckets.values()].flat(2))].map((p) => p.state);
}

// Enumerate legal slot choices and replaceable statuses via the same reducer
// used by the UI. Only incomparable partial configurations need to survive.
export function inventoryCandidates(
  catalog: InventoryCatalog,
  attack: string,
  inputs: readonly string[],
  trackUpgrades = true,
) {
  const memo = cache.get(catalog) ?? new Map<string, InventoryCandidate[]>();
  cache.set(catalog, memo);
  const key = attack + ":" + trackUpgrades + ":" + [...inputs].sort().join(",");
  const cached = memo.get(key);
  if (cached) return cached;
  const filter: Filter = (m) =>
    (!m.attackType || m.attackType === attack) &&
    inputs.includes(m.kind + ":" + m.stat);
  const special = (item: InventoryItem) =>
    ["item_ultimate_scepter", "item_ultimate_scepter_2"].includes(
      item.internalName,
    );
  const gifted = catalog.statuses.some((s) => s.id === "scepter-gifted");
  trackUpgrades ||= catalog.statuses.some(
    (s) => s.selfScepter && s.effects.some(filter),
  );
  const items = catalog.items.filter(
    (item) =>
      !item.automatic &&
      !(gifted && special(item)) &&
      ((trackUpgrades && special(item)) || effectsOf(item).some(filter)),
  );
  const statusEffects = (s: InventoryCatalog["statuses"][number]) =>
    s.levels?.flatMap((l) => l.effects) ?? s.effects;
  const statuses = catalog.statuses.filter(
    (s) => (trackUpgrades && s.upgrade) || statusEffects(s).some(filter),
  );
  const reduced = { ...catalog, items, statuses };
  const act = (state: HeroInventory, action: InventoryAction) =>
    updateInventory(state, action, reduced);
  const neutralStates: HeroInventory[] = [emptyInventory()];
  const neutralGroups = new Set<string>();
  for (const tier of catalog.neutralTiers) {
    const enchants = tier.enchantments.filter((e) => effectsOf(e).some(filter));
    const neutrals = catalog.neutralTiers
      .filter((t) => t.tier <= tier.tier)
      .flatMap((t) =>
        t.items
          .filter(
            (n) =>
              effectsOf(n).some(filter) ||
              (n.enchantmentAmplification && enchants.length),
          )
          .map((item) => ({ item, tier: t.tier })),
      );
    for (const item of [...enchants, ...neutrals.map((n) => n.item)])
      for (const m of effectsOf(item)) if (m.group) neutralGroups.add(m.group);
    for (const neutral of [null, ...neutrals]) {
      const start = act(emptyInventory(), {
        type: "neutral-tier",
        tier: neutral?.tier ?? tier.tier,
      });
      const equipped = neutral
        ? act(start, {
            type: "neutral-equip",
            target: "neutral",
            item: neutral.item.internalName,
          })
        : start;
      for (const choice of neutral ? variants(neutral.item) : [""]) {
        const mode = choice
          ? act(equipped, { type: "neutral-choice", choice })
          : equipped;
        const upgraded = act(mode, { type: "neutral-tier", tier: tier.tier });
        for (const enchant of [null, ...enchants]) {
          if (!neutral && !enchant) continue;
          const state = enchant
            ? act(upgraded, {
                type: "neutral-equip",
                target: "enchantment",
                item: enchant.internalName,
              })
            : upgraded;
          const amp = neutral?.item.enchantmentAmplification;
          for (const curio of amp ||
          (neutral && effectsOf(neutral.item).some((m) => m.curio && filter(m)))
            ? [false, true]
            : [false]) {
            const current = act(state, { type: "curio", enabled: curio });
            // Recraft scales an enchant linearly. Keep every count for mixed effects.
            const scaled = enchant ? effectsOf(enchant).filter(filter) : [];
            const mixed =
              scaled.some((e) => e.amount < 0) &&
              scaled.some((e) => e.amount > 0);
            const counts =
              amp && enchant && tier.tier === catalog.neutralTiers.at(-1)?.tier
                ? mixed
                  ? Array.from({ length: 101 }, (_, i) => i)
                  : [0, 100]
                : [0];
            for (const count of counts)
              neutralStates.push(
                count
                  ? act(current, { type: "bauble-recrafts", count })
                  : current,
              );
          }
        }
      }
    }
  }
  const groupsOf = (effects: InventoryEffect[]) =>
    effects.flatMap((m) => (m.group && filter(m) ? [m.group] : []));
  const itemGroups = groupsOf(items.flatMap(effectsOf));
  const pending = new Set([
    ...itemGroups,
    ...groupsOf(statuses.flatMap(statusEffects)),
  ]);
  const neutral = prune(
    neutralStates,
    { ...reduced, items: [], statuses: [] },
    attack,
    filter,
    pending,
    false,
  );
  let states = [emptyInventory()];
  const ordinary = items.flatMap((item) =>
    variants(item).map((choice) => ({ item, choice })),
  );
  for (const [i, { item, choice }] of ordinary.entries()) {
    const next = states.slice();
    for (let state of states) {
      if (
        special(item) &&
        state.statuses.some(
          (id) => statuses.find((s) => s.id === id)?.group === "scepter",
        )
      )
        continue;
      for (
        let slot = state.slots.filter(Boolean).length;
        slot < state.slots.length;
        slot++
      ) {
        state = act(state, { type: "equip", item: item.internalName, slot });
        if (choice) state = act(state, { type: "choice", slot, choice });
        next.push(state);
        if (
          special(item) ||
          effectsOf(item)
            .filter(filter)
            .every((m) => m.group)
        )
          break;
      }
    }
    const future = new Set([
      ...neutralGroups,
      ...groupsOf(statuses.flatMap(statusEffects)),
      ...groupsOf(ordinary.slice(i + 1).flatMap((o) => effectsOf(o.item))),
    ]);
    states = prune(
      next,
      reduced,
      attack,
      filter,
      future,
      i < ordinary.length - 1,
    );
  }
  const choices = new Map<string, typeof statuses>();
  for (const s of statuses) {
    const group = s.group ?? s.id;
    choices.set(group, [...(choices.get(group) ?? []), s]);
  }
  const groups = [...choices.values()];
  for (const [i, group] of groups.entries()) {
    const options = states.flatMap((state) => [
      state,
      ...group.flatMap((s) => {
        const applied = act(state, { type: "status", id: s.id, enabled: true });
        return (
          s.levels?.map((_, index) =>
            act(applied, { type: "status-level", id: s.id, level: index + 1 }),
          ) ?? [applied]
        );
      }),
    ]);
    states = prune(
      options,
      reduced,
      attack,
      filter,
      new Set([
        ...neutralGroups,
        ...groupsOf(
          groups
            .slice(i + 1)
            .flat()
            .flatMap(statusEffects),
        ),
      ]),
      false,
    );
  }
  const combined = states.flatMap((state) =>
    neutral.map((n) => ({
      ...n,
      slots: state.slots,
      statuses: state.statuses,
      statusLevels: state.statusLevels,
    })),
  );
  const result = prune(combined, reduced, attack, filter, new Set(), false).map(
    (state) => ({
      state,
      projection: projectInventory(state, catalog, attack),
    }),
  );
  memo.set(key, result);
  return result;
}
