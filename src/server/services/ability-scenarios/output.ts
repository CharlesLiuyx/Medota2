import { B } from "@/domain/ability-purpose/benchmark";
import type { OutputInputs } from "@/domain/ability-purpose/output";
import { catalogNumericValue } from "@/presentation/catalog-table";
import { deliveries, forestCurse741, type Delivery } from "./output-delivery";
import {
  add,
  div,
  evaluate,
  min,
  mul,
  other,
  pct,
  type Expr,
  type Input,
} from "./formula";
import type { SourceFields } from "./source";

// Costs and recovery refer to the very same event used for damage. For example,
// three Poison Attacks cost three arrows, not a free three-stack effect.
type Resource = Pick<
  OutputInputs,
  "interval" | "recovery" | "mana" | "cost" | "manaFormula" | "usesHealth"
>;
export type Use = {
  souvenir?: boolean;
  interval?: Expr;
  recovery?: Resource["recovery"];
  mana?: Expr;
  cost?: Resource["cost"];
};
const attack: Use = {
  interval: B.attackTime,
  recovery: "attack",
  mana: 0,
  cost: "passive",
};
const continuous: Use = { interval: 0, recovery: "continuous" };
const spendsHealth = new Set([
  "abaddon_death_coil",
  "centaur_double_edge",
  "huskar_burning_spear",
  "huskar_inner_fire",
  "huskar_life_break",
  "phoenix_fire_spirits",
  "phoenix_icarus_dive",
  "phoenix_sun_ray",
  "pudge_rot",
  "queenofpain_scream_of_pain",
  "slark_dark_pact",
  "techies_suicide",
]);
const everySpell: Use = { interval: B.window, recovery: "trigger" };
const poisonHits = min(B.hits, "max_stacks");
const use: Readonly<Record<string, Use>> = {
  ember_spirit_immolation: continuous,
  necrolyte_heartstopper_aura: continuous,
  phoenix_dying_light: continuous,
  pudge_rot: continuous,
  beastmaster_drums_of_slom: {
    interval: "max_drum_hit_interval",
    recovery: "trigger",
  },
  bex_engorge: {
    interval: other("bex_howling_mass", "AbilityCooldown"),
    mana: add("AbilityManaCost", other("bex_howling_mass", "AbilityManaCost")),
    recovery: "linked",
    cost: "linked",
  },
  doom_bringer_lvl_pain: {
    interval: "damage_debuff_duration",
    recovery: "trigger",
  },
  earthshaker_aftershock: everySpell,
  earthshaker_slugger: everySpell,
  ember_spirit_fire_remnant: {
    mana: add(
      "AbilityManaCost",
      other("ember_spirit_activate_fire_remnant", "AbilityManaCost"),
    ),
    cost: "linked",
  },
  gyrocopter_side_gunner_spawn_ability: {
    interval: "sidegunner_fire_rate",
    recovery: "trigger",
  },
  // Only the passive attacks were scored, not Parry, Impale or the active roar.
  kez_shodo_sai: attack,
  kez_kazurai_katana: attack,
  lone_druid_entangle: attack,
  leshrac_pulse_nova: {
    mana: add("AbilityManaCost", mul(B.window, "mana_cost_per_second")),
    cost: "upkeep",
  },
  lina_slow_burn: everySpell,
  obsidian_destroyer_arcane_orb: {
    mana: pct(B.mana, "mana_cost_percentage"),
    cost: "percent",
  },
  razor_storm_surge: everySpell,
  sandking_caustic_finale: everySpell,
  shredder_chakram: {
    mana: add("AbilityManaCost", mul(B.window, "mana_per_second")),
    cost: "upkeep",
  },
  snapfire_spit_creep: {
    interval: other("snapfire_gobble_up", "AbilityCooldown"),
    mana: add(
      "AbilityManaCost",
      other("snapfire_gobble_up", "AbilityManaCost"),
    ),
    recovery: "linked",
    cost: "linked",
  },
  storm_spirit_ball_lightning: {
    ...everySpell,
    mana: add(
      "ball_lightning_initial_mana_base",
      pct(B.maxMana, "ball_lightning_initial_mana_percentage"),
      mul(
        div(B.travel, 100),
        add(
          "ball_lightning_travel_cost_base",
          pct(B.maxMana, "ball_lightning_travel_cost_percent"),
        ),
      ),
    ),
    cost: "percent",
  },
  storm_spirit_overload: everySpell,
  techies_mutually_assured_destruction: {
    interval: B.deathPeriod,
    recovery: "trigger",
  },
  tiny_toss_tree: {
    interval: other("tiny_tree_grab", "AbilityCooldown"),
    mana: add("AbilityManaCost", other("tiny_tree_grab", "AbilityManaCost")),
    recovery: "linked",
    cost: "linked",
  },
  ursa_fury_swipes: {
    interval: B.hits * B.attackTime,
    recovery: "attack",
  },
  viper_poison_attack: {
    interval: mul(B.attackTime, poisonHits),
    recovery: "attack",
    mana: mul("AbilityManaCost", poisonHits),
    cost: "sequence",
  },
  warlock_eldritch_summoning: everySpell,
};

// Fling is granted only with Shard. Its pickup costs are on the four
// Shard ranks of Divided We Stand, independently of that spell's base ranks.
function pickup(sources: ReadonlyMap<string, SourceFields>, level: number) {
  const fields = sources.get("meepo_divided_we_stand");
  function shard(field: string) {
    const rows = fields?.get(field)?.modifiers;
    if (!Array.isArray(rows)) return;
    const mods = rows.filter((m) => m.key === "special_bonus_shard");
    if (mods.length !== 1 || String(mods[0].value).includes("%")) return;
    const values = catalogNumericValue(String(mods[0].value));
    if (!Array.isArray(values) || (values.length !== 1 && values.length !== 4))
      return;
    return Number(values[values.length === 1 ? 0 : level - 1]);
  }
  const interval = shard("AbilityCooldown"),
    mana = shard("AbilityManaCost");
  if (interval === undefined || mana === undefined) return;
  return { interval, mana, recovery: "linked", cost: "linked" } as const;
}

function valid(v: number | undefined): v is number {
  return v !== undefined && Number.isFinite(v) && v >= 0;
}

export function resources(
  owner: string,
  read: Input,
  fields: SourceFields,
  sources: ReadonlyMap<string, SourceFields>,
  level: number,
  triggerSeconds?: number,
  override?: Use,
): Resource | undefined {
  const passive = fields
    .get("AbilityBehavior")
    ?.value.split(/\s*\|\s*/)
    .includes("DOTA_ABILITY_BEHAVIOR_PASSIVE");
  const rule: Use | undefined =
    override ??
    (owner === "meepo_fling_release"
      ? pickup(sources, level)
      : (use[owner] ?? {}));
  if (!rule) return;
  const base =
    (rule.recovery === "attack" || rule.recovery === "continuous") &&
    rule.cost === "passive"
      ? 0
      : read("AbilityCooldown");
  if (!valid(base)) return;
  let interval = base;
  let recovery: Resource["recovery"] = "cast";
  const charges = read("AbilityCharges");
  // Optional charge upgrades have no base value. A restore time alone
  // (e.g. Aphotic Shield) does not make a charged ability.
  const chargeField = fields.get("AbilityCharges");
  const optional =
    chargeField?.value === "未提供" &&
    Array.isArray(chargeField.modifiers) &&
    chargeField.modifiers.some((m) => m.key?.startsWith("special_bonus_"));
  if ((!valid(charges) || !Number.isInteger(charges)) && !optional) return;
  if (rule.souvenir) {
    // These consumables are earned on deaths. Their 99 slots do not replenish over time.
    if (charges !== 99 || read("AbilityChargeRestoreTime") !== 0) return;
  } else if (charges && charges > 0) {
    const restore = read("AbilityChargeRestoreTime");
    if (!valid(restore) || restore <= 0) return;
    if (restore >= interval) {
      interval = restore;
      recovery = "charge";
    }
  }
  if (rule.interval !== undefined) {
    const wait = evaluate(rule.interval, read)?.value;
    if (!valid(wait)) return;
    if (wait >= interval) {
      interval = wait;
      recovery = rule.recovery ?? "trigger";
    }
  }
  if (triggerSeconds !== undefined) {
    if (!valid(triggerSeconds) || triggerSeconds <= 0) return;
    if (triggerSeconds >= interval) {
      interval = triggerSeconds;
      recovery = "trigger";
    }
  }
  if (
    rule.recovery !== "continuous" &&
    override?.recovery !== "trigger" &&
    interval < B.attackTime &&
    (passive ||
      deliveries[owner]?.aim === "attack" ||
      owner === "muerta_gunslinger" ||
      owner === "zuus_lightning_hands")
  ) {
    interval = B.attackTime;
    recovery = "attack";
  }
  const manaField =
    owner === "troll_warlord_whirling_axes_melee" ||
    owner === "troll_warlord_whirling_axes_ranged"
      ? "AbilityManacost"
      : "AbilityManaCost";
  const result =
    rule.mana === undefined &&
    (owner === "brewmaster_primal_split" || owner === "monkey_king_mischief")
      ? evaluate(read(manaField, { ranks: "extended" }) ?? NaN, read)
      : evaluate(rule.mana ?? manaField, read);
  if (!result || !valid(result.value)) return;
  return {
    interval,
    recovery,
    mana: result.value,
    ...(spendsHealth.has(owner) ? { usesHealth: true as const } : {}),
    cost: rule.cost ?? (passive ? "passive" : "cast"),
    ...(rule.mana !== undefined && typeof rule.mana === "function"
      ? { manaFormula: result.formula }
      : {}),
  };
}

export function delivery(
  owner: string,
  profile: Delivery,
  read: Input,
): Omit<OutputInputs, keyof Resource> | undefined {
  const { aim, shape } = profile;
  const size =
    profile.size !== undefined
      ? evaluate(profile.size, read)?.value
      : undefined;
  if (profile.size !== undefined && (!valid(size) || size === 0)) return;
  const share = evaluate(profile.share ?? 1, read)?.value;
  const speed = evaluate(profile.speed ?? 1, read)?.value;
  const delay = evaluate(profile.delay ?? 0, read)?.value;
  const channel = read("AbilityChannelTime");
  const hold = evaluate(profile.hold ?? 0, read)?.value;
  if (
    !valid(share) ||
    share > 1 ||
    !valid(speed) ||
    speed === 0 ||
    !valid(delay) ||
    !valid(channel) ||
    !valid(hold)
  )
    return;
  // Evasion starts at the cast point for aimed effects. Do not charge a
  // locked target for the flight time or a stun preceding damage.
  let predict = 0;
  if (
    size !== undefined &&
    aim !== "locked" &&
    aim !== "attack" &&
    aim !== "melee"
  ) {
    const point = read("AbilityCastPoint");
    if (!valid(point)) return;
    predict =
      point + delay + (profile.speed === undefined ? 0 : B.travel / speed);
  }
  // Life Drain moved its channel duration between fields in 7.42.
  const drain =
    owner === "pugna_life_drain" && !channel ? read("AbilityDuration") : 0;
  if (!valid(drain) || !valid(predict)) return;
  return {
    aim,
    shape,
    ...(size === undefined ? {} : { size }),
    share,
    predict,
    hold: Math.max(channel, hold, drain),
  };
}

export function outputInputs(
  owner: string,
  read: Input,
  sources: ReadonlyMap<string, SourceFields>,
  level: number,
  triggerSeconds?: number,
): OutputInputs | "delivery" | "resources" {
  const fields = sources.get(owner);
  if (!fields || !Object.hasOwn(deliveries, owner)) return "delivery";
  const profile =
    owner === "furion_curse_of_the_forest" && fields.has("damage_per_tree")
      ? forestCurse741
      : deliveries[owner];
  const hit = delivery(owner, profile, read);
  if (!hit) return "delivery";
  const cost = resources(owner, read, fields, sources, level, triggerSeconds);
  return cost ? { ...cost, ...hit } : "resources";
}
