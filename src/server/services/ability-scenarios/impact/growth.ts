import { B } from "@/domain/ability-purpose/benchmark";
import { clamp, type Context, type Rules, unavailable } from "./common";

// A ten-minute comparison, levels 10–15. Start with no stacks. The last
// event is one death. Income conversions are model points, not shop prices.
const creeps = 60,
  kills = 2,
  nearby = B.kills,
  levels = 5,
  start = B.heroLevel - levels;
const opportunity = (c: Context, max: number, field = "AbilityCooldown") => {
  const seconds = c.n(field);
  if (seconds <= 0) throw unavailable;
  return Math.min(max, Math.floor(B.farmTime / seconds));
};
const stats = (c: Context, n: number) => c.add("gAttr", 0.35 * n, n);
const gold = (c: Context, n: number) => c.add("goldIncome", n / 100, n);
const attack = (c: Context, n: number) => c.add("gAtk", n / 5, n);
const ability = (c: Context, n: number) => c.add("gSkills", 3.5 * n, n);
const income = (c: Context, n: number, g: number) =>
  c.add("repeatGold", (n * g) / 100, n, g);
const hp = (c: Context, n: number) => c.add("gHealth", n / 50, n);
const mana = (c: Context, n: number) => c.add("gMana", 0.8 * n, n);
const armor = (c: Context, n: number) => c.add("gArmor", 0.9 * n, n);
const amp = (c: Context, n: number) => c.add("gAmp", 0.6 * n, n);

export const growth: Rules = {
  alchemist_goblins_greed(c) {
    const first = c.m("gold"),
      inc = c.n("bonus_bonus_gold"),
      cap = c.n("bonus_gold_cap");
    const chain = c.n("duration") >= B.farmTime / creeps;
    let sum = 0;
    for (let j = 0; j < creeps; j++)
      sum += Math.min(cap, first + (chain ? j : 0) * inc);
    c.add("creepGold", sum / 100, creeps, sum);
  },
  arc_warden_runic_infusion(c) {
    stats(c, 2 * 3 * c.m("attributes") * c.n("bonus_stacks_per_rune_pickup"));
  },
  axe_culling_blade(c) {
    armor(c, kills * c.m("armorGain"));
    c.factor("kill", 0.85);
  },
  bane_ichor_of_nyctasha(c) {
    const loss =
      Math.min(c.n("max_terrors"), nearby) * c.n("status_resistance");
    c.add("gResist", loss * 0.2, loss);
    c.factor("prerequisite", 0.8);
  },
  bounty_hunter_big_game_hunter(c) {
    // Two of the three deaths are qualifying bounties at 300 gold each.
    income(c, 2, (300 * c.m("goldPct")) / 100);
  },
  bounty_hunter_jinada(c) {
    const n = opportunity(c, 12) * c.m("gold");
    c.add("stealGold", (1.25 * n) / 100, n);
    c.factor("onHit", 0.9);
  },
  bounty_hunter_track(c) {
    const n = opportunity(c, nearby);
    income(c, n, c.m("gold"));
    const ally = n * c.n("bonus_gold");
    c.add("teamGold", (ally * 0.5) / 100, ally);
    c.factor("prerequisite", 0.9);
  },
  chen_holy_persuasion(c) {
    const gain = c.has("gold")
      ? c.m("gold")
      : (B.bountyGold * c.m("goldPct")) / 100;
    income(c, opportunity(c, 10), gain);
  },
  doom_bringer_devour(c) {
    income(c, opportunity(c, 10), c.m("gold"));
  },
  invoker_invoke(c) {
    const already = [
      "first_ability_level",
      "second_ability_level",
      "third_ability_level",
    ].filter((k) => c.n(k) <= start).length;
    ability(c, Math.max(0, c.m("levelGain") - already));
  },
  legion_commander_duel(c) {
    attack(c, opportunity(c, kills) * c.m("damageGain"));
    c.factor("gWin", 0.7);
  },
  lich_death_charge(c) {
    const n = opportunity(c, 10, "AbilityChargeRestoreTime");
    const xp = c.has("xp") ? c.m("xp") : (B.bountyXp * c.m("xpPct")) / 100;
    c.add("xpIncome", (n * xp) / 200, xp, n);
  },
  life_stealer_feast(c) {
    // The older talent gave HP on every creep; it has no threshold field.
    const threshold = c.field("bonus_hp_per_creep_num_required")
      ? c.n("bonus_hp_per_creep_num_required")
      : 1;
    if (threshold <= 0) throw unavailable;
    hp(
      c,
      kills * c.m("healthGain") +
        Math.floor(creeps / threshold) * c.n("bonus_hp_per_creep"),
    );
  },
  lion_finger_of_death(c) {
    const n = opportunity(c, kills) * c.m("damageGain");
    c.add("gSpell", n * 0.05, n);
    c.factor("kill", 0.85);
  },
  lone_druid_spirit_bear(c) {
    const n = c.m("attributes") * levels;
    c.add("gBearer", n * 0.35, n);
    c.factor("gAcquired", 0.5);
  },
  marci_special_delivery(c) {
    const boost = c.m("levelGain"),
      pips = c.n("bonus_hp_tooltip");
    c.add("gCourier", boost * 0.4 + pips * 0.5, boost, pips);
  },
  muerta_supernatural(c) {
    const n = Math.min(c.n("max_stacks"), nearby);
    const kept = n - Math.floor(n / 2);
    amp(c, c.m("ampGain") * kept);
    c.factor("gLoss", 1, kept);
  },
  necrolyte_reapers_scythe(c) {
    const n = opportunity(c, kills);
    mana(c, c.m("manaGain") * n);
    const regen = c.n("hp_per_kill") * n;
    c.add("gRegen", regen * 0.3, regen);
    c.factor("kill", 0.85);
  },
  nevermore_necromastery(c) {
    const collected = Math.min(
      c.n("necromastery_max_souls"),
      kills * c.n("souls_per_hero_kill") + creeps * c.n("souls_per_kill"),
    );
    const kept =
      collected -
      Math.floor(collected * clamp(c.n("soul_release_tooltip") / 100));
    attack(c, kept * c.m("damageGain"));
    c.factor("gLoss", 1, kept);
  },
  oracle_diviners_deck(c) {
    const seconds = Math.min(c.n("duration"), B.farmTime);
    const extra = (((4000 * c.m("goldPct")) / 100) * seconds) / B.farmTime;
    gold(c, extra);
    c.factor("gBonus", 1, seconds);
  },
  pudge_innate_graft_flesh(c) {
    stats(c, kills * c.m("attributes"));
  },
  pugna_oblivion_savant(c) {
    amp(c, c.m("ampGain"));
    c.factor("gTower", 1, 1);
  },
  rattletrap_armor_power(c) {
    armor(c, c.m("armorGain"));
    c.factor("gItem", 0.55);
  },
  riki_backstab(c) {
    c.add("xpIncome", (kills * c.m("xp")) / 200, c.m("xp"), kills);
    const assists = nearby - kills,
      xp = c.n("bonus_xp_assist");
    c.add("assistXp", (assists * xp) / 200, xp, assists);
  },
  ringmaster_dark_carnival_souvenirs(c) {
    const n = c.m("itemsGained");
    c.add("gDisposable", n * 1.2, n);
  },
  rubick_curiosity(c) {
    const n =
      levels * c.n("curiosity_per_level") + nearby * c.n("curiosity_per_kill");
    attack(c, n * c.m("damageGain"));
    c.add(
      "gOther",
      n *
        (c.n("curiosity_aoe_bonus") / 100 + c.n("curiosity_modifier_amp") / 5),
    );
  },
  silencer_brain_drain(c) {
    stats(
      c,
      nearby * c.m("attributes") + c.n("silenced_bonus_int_steal_amount"),
    );
    c.factor("gTransfer", 1.25);
  },
  slark_essence_shift(c) {
    stats(c, kills * c.m("attributes"));
    c.factor("gTransfer", 1.25);
    c.factor("location", 0.85);
  },
  storm_spirit_galvanized(c) {
    const step = c.n("level_divisor");
    if (step <= 0) throw unavailable;
    const gained =
      kills + Math.floor(B.heroLevel / step) - Math.floor(start / step);
    const kept = Math.max(0, gained - c.n("charges_per_death"));
    mana(c, kept * c.n("mp_per_kill") + gained * c.m("manaGain"));
    c.factor("gLoss", 1, kept);
  },
  tidehunter_leviathans_catch(c) {
    const n = nearby + Math.floor(B.heroLevel / 2) - Math.floor(start / 2);
    hp(c, n * c.m("healthGain"));
    const range = n * c.n("fish_attack_range"),
      block = n * c.n("fish_damage_block");
    c.add("gRange", range / 50, range);
    c.add("gBlock", block * 0.15, block);
  },
  winter_wyvern_eldwurms_edda(c) {
    if (c.n("tooltip_seconds") > B.farmTime) throw unavailable;
    ability(c, c.m("levelGain"));
    stats(c, (B.int * c.n("tooltip_int_pct")) / 100);
  },
  witch_doctor_gris_gris(c) {
    gold(c, c.m("gold"));
  },
  chaos_knight_fundamental_forging(c) {
    const n = c.m("itemsGained");
    c.add("gEnchant", 3 * n, n);
  },
};
