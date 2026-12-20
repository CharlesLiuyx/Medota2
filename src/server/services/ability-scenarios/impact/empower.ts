import { B } from "@/domain/ability-purpose/benchmark";
import { physicalDamageMultiplier } from "@/domain/attribute-mechanics";
import { mul, other, orb, rank } from "../formula";
import { damageFactor, damageSource } from "../mitigation";
import {
  clamp,
  constant,
  everySpell,
  everyAttack,
  unavailable,
  type Context,
  type Rules,
} from "./common";

// Gain in the same five seconds: 170 total attack speed and 1.7 BAT give
// one hit/s before buffs. A faster attack uses the boosted damage exactly once.
// Utility (mana, range, new casts) is valued in equivalent combat points.
const bat = 1.7,
  speed = 170,
  phys = damageFactor("physical"),
  mag = damageFactor("magical");
const hit = B.attack * phys,
  spell = B.spell * mag;
const windowOf = (c: Context) =>
  c.has("buffTime") ? c.m("buffTime") : B.window;
const t = (c: Context) => clamp(windowOf(c), B.window);
const steady = (c: Context) => {
  c.use = constant;
};
const cast = (c: Context) => {
  c.use = everySpell;
};
const attack = (c: Context) => {
  c.use = everyAttack;
  c.factor("onHit", 0.9);
};
const ally = (c: Context) => c.factor("ally", 1.12);
const units = (c: Context) => c.factor("buffUnit", 1.18);
const kill = (c: Context) => {
  c.factor("kill", 0.68);
  c.wait = B.deathPeriod;
};
const delay = (c: Context, s: number) =>
  c.factor("windup", 1 - (0.5 * s) / (s + 3), s);
const health = (c: Context, n: number) =>
  c.factor("healthSpending", 1 / (1 + n / B.missingHp), n);
const rate = (bonus: number, base = bat) =>
  clamp(speed + bonus, 700) / (100 * base);
function power(c: Context, v = c.m("attack"), seconds = t(c)) {
  c.add("punch", v * phys * seconds, v, seconds);
}
function percent(c: Context, p = c.m("attackPct"), seconds = t(c)) {
  power(c, (B.attack * p) / 100, seconds);
}
function haste(
  c: Context,
  v = c.m("attackSpeed"),
  seconds = t(c),
  bonus = 0,
  limit?: number,
) {
  const r = rate(v);
  if (r < 1) throw unavailable;
  const n =
    (r - 1) * Math.min(seconds, limit === undefined ? seconds : limit / r);
  c.add("faster", n * (B.attack + bonus) * phys, v, n);
  if (limit !== undefined) c.factor("rapidCap", 1, limit);
}
function once(c: Context, v = c.m("attack")) {
  power(c, v, 1);
  c.factor("singleStrike", 1);
}
function range(c: Context, v = c.m("range"), seconds = t(c)) {
  c.add("buffRange", (hit * seconds * 0.5 * v) / (v + 300), v, seconds);
}
function reach(c: Context, v = c.m("castRange")) {
  c.add("buffCast", (spell * 0.5 * v) / (v + 300), v);
}
function wider(c: Context, v = c.m("areaBonus")) {
  const old = B.radius ** 2,
    area = (B.radius + v) ** 2;
  c.add("buffArea", (spell * (area - old)) / (area + old), v, B.radius);
}
function amp(c: Context, v = c.m("spellAmp")) {
  c.add("buffSpell", (spell * v) / 100, v);
}
function boost(c: Context, v = c.m("outgoing"), seconds = t(c)) {
  c.add("buffBoth", ((hit * seconds + spell) * v) / 100, v);
}
function mana(c: Context, v = c.m("manaBudget")) {
  const available = Math.min(B.maxMana - B.mana, v);
  c.add(
    "buffMana",
    (0.5 * spell * available) / (available + B.castMana),
    available,
  );
}
function regen(c: Context, v = c.m("mana")) {
  mana(c, v * t(c));
}
function stats(c: Context, v = c.m("statBonus")) {
  c.add("buffStat", v * phys * t(c), v);
}
function swap(c: Context) {
  stats(c);
  c.factor("buffConvert", 0.45);
  c.use = {
    interval: 0,
    recovery: "continuous",
    mana: mul("mana_cost", B.window),
    cost: "upkeep",
  };
}
function cd(c: Context, v = c.m("cooldownPct"), n = 1) {
  c.add("buffCooldown", spell * n * clamp(v / 100), v, n);
}
function grant(c: Context, v = c.m("granted")) {
  c.add("buffSkill", spell * 0.65 * Math.log2(1 + v), v);
}
function echoes(c: Context, v = c.m("extraEffects")) {
  c.add("buffEcho", spell * v, v);
}
function day(c: Context) {
  const s = windowOf(c);
  c.add("buffNight", (0.2 * (hit * B.window + spell) * s) / (s + 10), s);
  c.factor("prerequisite", 0.55);
}
function spill(c: Context, n: number, p: number, hits = t(c)) {
  c.add("buffSplash", (hit * hits * n * p) / 100, n, p);
  c.factor("unitShared", 0.8);
}
function charges(c: Context, v: number) {
  const n = c.m("chargeGain");
  c.add("buffCharge", v * n, n);
}
function wolf(c: Context) {
  const field = (key: string) => c.n(other("lycan_shapeshift", key));
  percent(c, (field("crit_chance") * (field("crit_multiplier") - 100)) / 100);
  delay(c, field("transformation_time"));
}
function demon(c: Context) {
  const field = (key: string) => c.n(other("terrorblade_metamorphosis", key));
  const v = field("bonus_damage"),
    n = t(c),
    interval = field("base_attack_time");
  power(c, v);
  range(c, field("bonus_range"));
  units(c);
  const extra = n * (rate(0, interval) - 1);
  c.add("bat", extra * (B.attack + v) * phys, interval, extra);
  delay(c, field("transformation_time"));
}
export const empower: Rules = {
  abaddon_frostmourne: (c) => {
    haste(
      c,
      c.field("curse_self_attack_speed")
        ? c.n("curse_self_attack_speed")
        : c.m("attackSpeed"),
      clamp(c.n("curse_duration"), B.window),
    );
    c.factor("party", 1.2, 2);
    attack(c);
  },
  abyssal_underlord_atrophy_aura: (c) => {
    power(c);
    kill(c);
  },
  alchemist_berserk_potion: (c) => {
    haste(c, c.m("attackSpeed"), clamp(c.n("duration"), B.window));
    ally(c);
  },
  alchemist_chemical_rage: (c) => {
    const v = c.n("base_attack_time"),
      n = (rate(0, v) - 1) * t(c);
    c.add("bat", hit * n, v, n);
    delay(c, c.n("transformation_time"));
  },
  ancient_apparition_chilling_touch: (c) => {
    range(c, c.m("range"), 1);
    c.factor("singleStrike", 1);
  },
  arc_warden_magnetic_field: (c) => {
    haste(c);
    c.area("radius");
    c.factor("location", 0.85);
  },
  arc_warden_runic_infusion: (c) => {
    stats(c);
    c.factor("prerequisite", 0.75);
    c.wait = 120;
  },
  axe_culling_blade: (c) => {
    cd(c);
    c.factor("resets", 0.8);
    kill(c);
  },
  axe_one_man_army: (c) => {
    stats(c);
    c.factor("prerequisite", 0.7);
    steady(c);
  },
  beastmaster_inner_beast: (c) => {
    haste(c);
    units(c);
    steady(c);
  },
  bex_howling_mass: (c) => {
    const v = c.n("damage_per_second");
    c.add("buffForm", v * t(c) * mag, v, t(c));
    c.factor("maintain", 0.7);
    delay(c, c.n("transform_duration"));
  },
  bloodseeker_bloodrage: (c) => {
    haste(c);
    amp(c);
    health(c, (t(c) * B.maxHp * c.n("damage_pct")) / 100);
  },
  brewmaster_drunken_brawler: (c) => {
    haste(
      c,
      (c.m("attackSpeed") * c.n("brewed_up_bonus")) / 100,
      clamp(c.n("brewed_up_duration"), B.window),
    );
    cast(c);
    c.factor("prerequisite", 0.8);
  },
  bristleback_prickly: (c) => {
    boost(c);
    attack(c);
    c.factor("position", 0.65);
  },
  bristleback_warpath: (c) => {
    const n = Math.min(c.n("max_stacks"), B.hits);
    power(c, n * c.m("attack"));
    cast(c);
    c.factor("skillGroup", 0.8, n);
  },
  broodmother_insatiable_hunger: (c) => {
    percent(c);
    units(c);
    if (c.owner === "lycan_feral_impulse") steady(c);
  },
  chen_penitence: (c) => {
    haste(c);
    c.factor("party", 1.3, 2);
    c.factor("maintain", 0.8);
  },
  chen_zealot: (c) => {
    const p = c.m("spellAmp");
    c.add("buffWorker", ((60 * phys * t(c) + spell) * p) / 100, p);
    c.factor("unitAcquire", 0.85);
    steady(c);
  },
  clinkz_infernal_shred: (c) => {
    const p = c.n("max_armor_piercing_pct"),
      mult = physicalDamageMultiplier(B.targetArmor * (1 - p / 100));
    c.add("buffPierce", B.attack * (mult - phys) * t(c), p);
    c.factor("ramp", 0.75);
    attack(c);
  },
  clinkz_strafe: (c) => {
    haste(c);
    range(c);
    units(c);
  },
  crystal_maiden_brilliance_aura: (c) => {
    regen(
      c,
      c.n("proximity_mana_regen_tooltip") +
        (B.manaRegen * c.n("mana_regen_amp")) / 100,
    );
    c.factor("party", 1.5, 5);
    steady(c);
  },
  dark_seer_aggrandize: (c) => {
    haste(c, B.int * c.n("int_to_atkspd"));
    mana(c, (((B.maxMana * c.m("manaPct")) / 100) * B.window) / 120);
    steady(c);
  },
  dark_willow_pixie_dust: (c) => {
    regen(c, (B.manaRegen * c.m("manaPct")) / 100);
    steady(c);
  },
  dark_willow_shadow_realm: (c) => {
    range(c, c.m("range"), 1);
    c.factor("singleStrike", 1);
  },
  dawnbreaker_break_of_dawn: (c) => {
    percent(c);
    steady(c);
    c.factor("day", 0.4);
  },
  dawnbreaker_solar_guardian: day,
  dazzle_nothl_projection: (c) => {
    cd(c);
    c.factor("specificSpell", 0.8);
    c.factor("limit", 0.85);
  },
  doom_bringer_devour: (c) => {
    grant(c);
    c.factor("unitAcquire", 0.75);
  },
  dragon_knight_elder_dragon_form: (c) => {
    range(c);
    reach(c);
    const p = c.n(rank("ranged_splash_damage_pct"));
    if (p > 0) spill(c, 1, p);
  },
  dragon_knight_wyrms_wrath: (c) => {
    wider(c);
    steady(c);
  },
  drow_ranger_glacier: (c) => {
    range(c);
    c.factor("location", 0.8);
    ally(c);
  },
  drow_ranger_marksmanship: (c) => {
    power(c);
    attack(c);
    c.factor("prerequisite", 0.85);
  },
  drow_ranger_trueshot: (c) => {
    stats(c);
    haste(c, c.m("statBonus"), t(c), c.m("statBonus"));
    c.area("radius", 0.3);
    steady(c);
  },
  earth_spirit_stone_caller: (c) => {
    const n = Math.max(0, c.n("AbilityCharges") - 1);
    percent(c, c.m("attackPct") * n + c.n("attack_damage_per_stone_used"));
    c.factor("useCharges", 1, n);
    c.factor("prerequisite", 0.85);
  },
  earthshaker_enchant_totem: (c) => {
    once(c, (B.attack * c.m("attackPct")) / 100);
    range(c, c.n("bonus_attack_range"), 1);
  },
  elder_titan_ancestral_spirit: (c) => {
    power(c);
    c.factor("prerequisite", 0.75);
  },
  enchantress_rabblerouser: (c) => {
    const p = c.m("outgoing");
    c.add("buffWorker", (60 * phys * t(c) * p) / 100, p);
    c.factor("unitAcquire", 0.8);
    steady(c);
  },
  furion_spirit_of_the_forest: (c) => {
    percent(c);
    c.factor("location", 0.75);
    steady(c);
  },
  grimstroke_soul_chain: (c) => {
    echoes(c);
    c.factor("unitShared", 0.75);
    c.factor("prerequisite", 0.85);
  },
  gyrocopter_flak_cannon: (c) => {
    const n = c.n("max_attacks");
    spill(
      c,
      B.units - 1,
      c.field("attack_effectiveness") ? c.n("attack_effectiveness") : 100,
      Math.min(n, t(c)),
    );
    c.factor("rapidCap", 1, n);
  },
  huskar_berserkers_blood: (c) => {
    haste(c);
    steady(c);
  },
  huskar_blood_magic: (c) => {
    mana(c);
    health(c, B.castMana * mag);
    c.factor("itemEffect", 0.8);
    cast(c);
  },
  invoker_alacrity: (c) => {
    const a = c.has("attack") ? c.m("attack") : c.n(orb("bonus_damage")),
      v = c.has("attackSpeed")
        ? c.m("attackSpeed")
        : c.n(orb("bonus_attack_speed"));
    power(c, a);
    haste(c, v, t(c), a);
    ally(c);
  },
  invoker_exort: (c) => {
    power(c);
    steady(c);
  },
  invoker_ghost_walk: (c) => {
    regen(c);
    c.factor("maintain", 0.85);
  },
  invoker_invoke: (c) => {
    cd(c);
    c.factor("specificSpell", 0.8);
  },
  invoker_quas: (c) => {
    stats(c);
    steady(c);
  },
  invoker_wex: (c) => {
    haste(c);
    steady(c);
    c.factor("prerequisite", 0.9);
  },
  jakiro_double_trouble: (c) => {
    c.add("buffProc", ((hit * B.procChance) / 100) * c.m("extraEffects"));
    attack(c);
  },
  juggernaut_bladeform: (c) => {
    stats(c);
    haste(c, c.m("statBonus"), t(c), c.m("statBonus"));
    c.factor("rest", 0.72);
    steady(c);
  },
  juggernaut_omni_slash: (c) => {
    const a = c.m("attack"),
      v = c.m("attackSpeed"),
      mult = c.n("attack_rate_multiplier"),
      n = (rate(v) * mult - 1) * t(c);
    power(c);
    c.add("faster", n * (B.attack + a) * phys, v, n);
    c.factor("buffRate", 1, mult);
    c.factor("unitTarget", 0.85);
  },
  keeper_of_the_light_chakra_magic: (c) => {
    mana(c);
    cd(c, (100 * c.n("cooldown_reduction")) / 15, B.cooling);
    ally(c);
  },
  keeper_of_the_light_spirit_form: (c) => {
    reach(c);
    c.factor("specificSpell", 0.9);
  },
  kez_falcon_rush: (c) => {
    power(c, c.n("base_echo_damage"));
    c.factor("moveAttack", 0.8);
  },
  kez_switch_weapons: (c) => {
    once(c, (B.attack * c.m("outgoing")) / 100);
    c.factor("prerequisite", 0.9);
  },
  kunkka_tidebringer: (c) => {
    once(c);
    spill(c, 1, c.n("cleave_damage") * (1 + c.m("attack") / B.attack), 1);
    c.factor("buffLines", 0.8);
  },
  largo_amphibian_rhapsody: (c) => {
    grant(c);
    c.factor("limit", 0.65);
  },
  largo_croak_of_genius: (c) => {
    boost(c, c.n("damage_portion_pct"));
    mana(c, (B.castMana * c.n("mana_cost_reduction")) / 100);
    ally(c);
    c.factor("deferredHeal", 0.85);
  },
  largo_encore: (c) => {
    const s = windowOf(c);
    c.add("buffDuration", (0.25 * (hit * B.window + spell) * s) / B.window, s);
    cast(c);
    ally(c);
  },
  largo_song_fight_song: (c) => {
    amp(c);
    c.area("radius");
    c.factor("maintain", 0.85);
  },
  legion_commander_duel: (c) => {
    power(c);
    kill(c);
    c.factor("gWin", 0.7);
  },
  legion_commander_overwhelming_odds: (c) => {
    haste(c);
    c.factor("prerequisite", 0.9);
  },
  leshrac_defilement: (c) => {
    wider(c);
    steady(c);
  },
  lich_death_charge: (c) => {
    mana(c);
    c.factor("unitAcquire", 0.75);
  },
  life_stealer_ghoul_frenzy: (c) => {
    haste(c);
    steady(c);
  },
  lina_fiery_soul: (c) => {
    haste(c);
    cast(c);
    c.factor("ramp", 0.85);
  },
  lina_flame_cloak: (c) => amp(c),
  lion_finger_of_death: (c) => {
    power(c);
    range(c, c.n("punch_attack_range"));
    c.factor("buffMelee", 0.75);
  },
  lion_mana_drain: (c) => {
    mana(c);
    c.factor("channel", 0.65, c.n("AbilityChannelTime"));
  },
  lion_to_hell_and_back: (c) => {
    amp(c);
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.65);
  },
  lone_druid_true_form: (c) => {
    power(c);
    delay(c, c.n("transformation_time"));
    c.factor("buffMelee", 0.8);
  },
  luna_eclipse: day,
  luna_lunar_blessing: (c) => {
    power(c);
    c.area("radius", 0.3);
    steady(c);
  },
  lycan_feral_impulse: (c) => {
    percent(c);
    units(c);
    if (c.owner === "lycan_feral_impulse") steady(c);
  },
  lycan_shapeshift: wolf,
  lycan_wolf_bite: (c) => {
    wolf(c);
    ally(c);
  },
  magnataur_empower: (c) => {
    percent(c);
    spill(c, 1, c.n("cleave_damage_pct") * (1 + c.m("attackPct") / 100));
    ally(c);
  },
  marci_bodyguard: (c) => {
    percent(c);
    c.factor("party", 1 + (0.3 * c.n("max_partner_penalty")) / 100, 2);
  },
  marci_unleash: (c) => {
    const v = c.m("attackSpeed"),
      n = c.n("charges_per_flurry"),
      gap = c.n("time_between_flurries"),
      seconds = n / ((speed + v) / (100 * bat)) + gap;
    if (seconds <= 0) throw unavailable;
    const extra = Math.max(0, n / seconds - 1) * t(c);
    c.add("burstHits", hit * extra, v, n, gap);
    c.factor("maintain", 0.9);
  },
  medusa_mystic_snake: (c) => {
    mana(c);
    c.factor("unitTarget", 0.9);
  },
  medusa_split_shot: (c) => {
    const n = Math.min(c.n("arrow_count"), B.units - 1);
    spill(c, n, c.m("attackPct"));
    attack(c);
  },
  meepo_geomancy: (c) => {
    charges(c, hit * 0.2);
    steady(c);
    c.factor("location", 0.75);
  },
  mirana_invis: (c) => {
    boost(c, c.m("attackPct"));
    delay(c, c.n("fade_delay"));
  },
  mirana_leap: (c) => haste(c),
  monkey_king_jingu_mastery: (c) => {
    const n = Math.min(t(c), c.n("charges")),
      need = c.n("required_hits");
    power(c, c.m("attack"), n);
    c.factor("ramp", n / (n + need));
    attack(c);
    c.wait = need + n;
  },
  morphling_ebb_and_flow: (c) => {
    range(c);
    reach(c, (B.str * c.n("cast_range_per_str")) / 100);
    steady(c);
  },
  morphling_morph_agi: swap,
  morphling_morph_str: swap,
  morphling_replicate: (c) => {
    grant(c, c.has("granted") ? c.m("granted") : B.copiedAbilities);
    c.factor("unitTarget", 0.85);
  },
  muerta_pierce_the_veil: (c) => {
    const p = c.m("attackPct");
    c.add(
      "punch",
      ((B.attack + (B.attack * p) / 100) * mag - hit) * t(c),
      (B.attack * p) / 100,
      t(c),
    );
    delay(c, c.n("transform_duration"));
  },
  muerta_supernatural: (c) => {
    const n = Math.min(c.n("max_stacks"), B.kills);
    amp(c, n * c.m("spellAmp"));
    c.factor("useCharges", 0.85, n);
    kill(c);
  },
  necrolyte_sadist: (c) => {
    regen(c);
    c.wait = B.farmTime / 60;
    c.factor("kill", 0.85);
  },
  nevermore_frenzy: (c) => haste(c),
  nevermore_necromastery: (c) => {
    power(c);
    kill(c);
  },
  night_stalker_darkness: (c) => {
    power(c);
    day(c);
  },
  night_stalker_hunter_in_the_night: (c) => {
    haste(c);
    steady(c);
    c.factor("night", 0.6);
  },
  night_stalker_midnight_feast: (c) => {
    mana(
      c,
      c.has("manaBudget")
        ? c.m("manaBudget")
        : (B.maxMana * c.m("manaPct")) / 100,
    );
    c.factor("unitAcquire", 0.8);
    c.factor("night", 0.65);
  },
  nyx_assassin_burrow: (c) => {
    reach(c, c.n("cast_range"));
    cd(c);
    delay(c, c.n("AbilityCastPoint"));
    c.factor("stationary", 0.75);
  },
  nyx_assassin_scarab_metabolism: (c) => {
    regen(c);
    steady(c);
    c.factor("rest", 0.7);
  },
  obsidian_destroyer_equilibrium: (c) => {
    const p = c.n("proc_chance");
    mana(
      c,
      (Math.min(B.maxMana - B.mana, (B.maxMana * c.m("manaPct")) / 100) * p) /
        100,
    );
    c.factor("chance", 1, p);
    cast(c);
  },
  obsidian_destroyer_objurgation: (c) => {
    mana(c);
    steady(c);
  },
  ogre_magi_bloodlust: (c) => {
    haste(c);
    ally(c);
  },
  ogre_magi_dumb_luck: (c) => {
    mana(c);
    steady(c);
    c.factor("limit", 0.8);
  },
  ogre_magi_multicast: (c) => {
    echoes(c);
    cast(c);
  },
  omniknight_hammer_of_purity: (c) => {
    range(c, c.m("range"), 1);
    c.factor("singleStrike", 1);
  },
  oracle_diviners_deck: (c) => {
    amp(c);
    c.wait = c.n("duration");
    c.factor("selectCard", 0.6);
  },
  phantom_assassin_phantom_strike: (c) => {
    haste(c);
    c.factor("unitTarget", 0.85);
  },
  phantom_lancer_illusory_armaments: (c) => {
    percent(c, c.n("outgoing_floor"));
    c.factor("prerequisite", 0.6);
    cast(c);
  },
  phoenix_supernova: (c) => {
    cd(c);
    delay(c, c.n("AbilityDuration"));
    c.factor("ward", 0.7);
  },
  primal_beast_colossal: (c) => {
    wider(c);
    steady(c);
  },
  primal_beast_uproar: (c) => {
    power(c);
    c.wait = B.window;
    c.factor("onDamage", 0.8);
  },
  puck_puckish: (c) => {
    mana(c);
    cast(c);
    c.factor("reactive", 0.7);
  },
  pugna_oblivion_savant: (c) => {
    amp(c);
    c.wait = B.farmTime;
    c.factor("gTower", 0.65, 1);
  },
  rattletrap_armor_power: (c) => {
    amp(c);
    steady(c);
  },
  rattletrap_overclocking: (c) => {
    const p = c.n("rocket_flare_damage_pct");
    amp(c, p);
    wider(c, (B.radius * c.n("hookshot_radius_bonus_pct")) / 100);
    c.factor("specificSpell", 0.75);
    c.factor(
      "aftershock",
      windowOf(c) / (windowOf(c) + c.n("debuff_duration")),
    );
  },
  razor_static_link: (c) => {
    power(c, c.m("attack") / 2);
    c.factor("maintain", 0.8);
  },
  ringmaster_strongman_tonic: (c) => {
    stats(
      c,
      c.n("strength_bonus_base") +
        B.heroLevel * c.n("strength_bonus_per_level"),
    );
    ally(c);
  },
  rubick_arcane_supremacy: (c) => {
    amp(c);
    reach(c);
    steady(c);
  },
  rubick_curiosity: (c) => {
    const n = B.heroLevel * c.n("curiosity_per_level");
    power(c, n * c.m("attack"));
    wider(c, n * c.n("curiosity_aoe_bonus"));
    c.factor("useCharges", 1, n);
    steady(c);
  },
  rubick_spell_steal: (c) => {
    grant(c, c.has("granted") ? c.m("granted") : 1);
    cd(c);
    c.factor("prerequisite", 0.8);
  },
  shredder_exposure_therapy: (c) => {
    mana(c, B.units * c.m("mana"));
    cast(c);
    c.factor("location", 0.8);
  },
  silencer_brain_drain: (c) => {
    boost(c, c.m("outgoing"), B.control);
    cast(c);
    c.factor("prerequisite", 0.8);
  },
  skeleton_king_bone_guard: (c) => {
    charges(c, hit * 0.65);
    kill(c);
  },
  skeleton_king_vampiric_spirit: (c) => {
    haste(c, c.m("attackSpeed"), clamp(c.n("duration"), B.window));
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.65);
  },
  skywrath_mage_shield_of_the_scion: (c) => {
    stats(c);
    cast(c);
    c.factor("onHit", 0.9);
  },
  slardar_seaborn_sentinel: (c) => {
    percent(c);
    steady(c);
    c.factor("location", 0.75);
  },
  slark_essence_shift: (c) => {
    stats(c);
    haste(c, c.m("statBonus"), t(c), c.m("statBonus"));
    c.factor("ramp", 0.7);
    attack(c);
    c.wait = B.hits;
  },
  snapfire_boomstick: (c) => {
    const d =
      (c.n("distance_threshold_min") + c.n("distance_threshold_max")) / 2;
    boost(c, c.m("outgoing") / 2);
    steady(c);
    c.factor("close", 0.8, d);
  },
  snapfire_lil_shredder: (c) => {
    const n = c.n("buffed_attacks"),
      s = Math.min(
        t(c),
        n / rate(c.n("attack_speed_bonus"), c.n("base_attack_time")),
      ),
      v = c.n("damage") + (B.attack * c.n("damage_pct")) / 100;
    c.add("specialAttack", Math.max(0, v * n - B.attack * s) * phys, v, s, n);
    range(c, c.m("range"), s);
  },
  sniper_assassinate: (c) => {
    cd(c);
    c.factor("resets", 0.8);
    kill(c);
  },
  sniper_take_aim: (c) => {
    range(c, c.m("range") + c.n("passive_attack_range_bonus"));
    c.factor("direction", 0.85);
  },
  storm_spirit_galvanized: (c) => {
    regen(c);
    steady(c);
  },
  sven_gods_strength: (c) => percent(c),
  sven_wrath_of_god: (c) => {
    power(c);
    steady(c);
  },
  techies_minefield_sign: (c) => {
    amp(c, c.m("outgoing"));
    c.factor("specificSpell", 0.75);
  },
  techies_mutually_assured_destruction: (c) => {
    regen(c);
    steady(c);
  },
  templar_assassin_inner_peace: (c) => {
    regen(c);
    delay(c, c.n("time_until_max_bonus"));
    c.factor("stationary", 0.65);
    steady(c);
  },
  templar_assassin_psi_blades: (c) => {
    range(c);
    spill(c, 1, c.n("attack_spill_pct"));
    c.factor("buffLines", 0.6);
    attack(c);
  },
  templar_assassin_refraction: (c) => {
    const n = c.n("instances");
    power(c, c.m("attack"), Math.min(n, t(c)));
    c.factor("rapidCap", 1, n);
  },
  terrorblade_dark_unity: (c) => {
    const p = c.m("attackPct");
    c.add("buffWorker", (hit * t(c) * p) / 100, p);
    steady(c);
    c.factor("prerequisite", 0.7);
  },
  terrorblade_demon_zeal: (c) => {
    haste(c);
    units(c);
    health(c, (B.hp * c.n("health_cost_pct")) / 100);
    c.factor("limit", 0.8);
  },
  terrorblade_metamorphosis: demon,
  terrorblade_terror_wave: demon,
  tidehunter_leviathans_catch: (c) => {
    range(c);
    c.factor("prerequisite", 0.85);
    c.wait = B.deathPeriod;
  },
  tinker_eureka: (c) => {
    cd(c);
    steady(c);
    c.factor("itemEffect", 0.75);
  },
  tinker_rearm: (c) => {
    cd(c);
    const s = c.n("AbilityChannelTime");
    c.factor("channel", 1 / (1 + s / 3), s);
  },
  tiny_grow: (c) => {
    const v = c.n("attack_speed_reduction");
    c.add(
      "attackFactor",
      Math.max(0, rate(v) * (B.attack + c.m("attack")) - B.attack) *
        phys *
        t(c),
      v,
      t(c),
    );
    c.add(
      "specialAttack",
      c.n("toss_bonus_damage") * mag * 0.5,
      c.n("toss_bonus_damage"),
      B.window,
      1,
    );
    steady(c);
  },
  tiny_tree_grab: (c) => {
    const s = Math.min(t(c), c.n("attack_count"));
    power(c, c.m("attack"), s);
    range(c, Math.max(0, c.n("attack_range") - 150), s);
    spill(c, 1, c.n("splash_pct"), s);
    c.factor("location", 0.75);
  },
  troll_warlord_battle_trance: (c) => {
    haste(c);
    c.factor("moveAttack", 0.75);
  },
  troll_warlord_fervor: (c) => {
    const n = Math.min(c.n("max_stacks"), (B.window - 1) / 2);
    haste(c, n * c.m("attackSpeed"));
    attack(c);
    c.factor("buffGap", 0.85, n);
  },
  troll_warlord_switch_stance: (c) => {
    range(c);
    steady(c);
    c.factor("buffTaken", 0.8);
  },
  undying_flesh_golem: (c) => stats(c, (B.str * c.n("str_percentage")) / 100),
  ursa_maul: (c) => {
    power(c);
    steady(c);
  },
  ursa_overpower: (c) =>
    haste(c, c.m("attackSpeed"), t(c), 0, c.n("max_attacks")),
  vengefulspirit_command_aura: (c) => {
    percent(c, c.m("attackPct") * (1 + c.n("self_multiplier") / 100));
    c.area("aura_radius", 0.35);
    steady(c);
  },
  vengefulspirit_retribution: (c) => {
    boost(c);
    c.factor("prerequisite", 0.55);
    steady(c);
  },
  venomancer_noxious_plague: (c) => {
    echoes(c);
    c.factor("unitShared", 0.6);
    c.factor("deferredHeal", 0.8);
  },
  visage_grave_chill: (c) => {
    haste(c, c.m("attackSpeed"), clamp(c.n("chill_duration"), B.window));
    units(c);
    c.factor("unitTarget", 0.9);
  },
  visage_silent_as_the_grave: (c) => {
    percent(c, c.m("attackPct"), c.n("bonus_duration"));
    units(c);
  },
  visage_soul_assumption: (c) => {
    charges(c, c.n("soul_charge_damage") * mag);
    c.factor("prerequisite", 0.8);
  },
  void_spirit_intrinsic_edge: (c) => {
    haste(c);
    steady(c);
  },
  weaver_threads_of_fate: (c) => {
    percent(c);
    cast(c);
    c.factor("maintain", 0.8);
  },
  windrunner_focusfire: (c) => {
    const v = c.m("attackSpeed"),
      p = 100 + c.n("focusfire_damage_reduction");
    c.add("rapid", hit * t(c) * Math.max(0, (rate(v) * p) / 100 - 1), v, p);
    c.factor("unitTarget", 0.8);
  },
  winter_wyvern_arctic_burn: (c) => {
    range(c);
    c.factor("rapidCap", 1, c.n("max_attacks"));
  },
  winter_wyvern_eldwurms_edda: (c) => {
    stats(c);
    steady(c);
    c.factor("gDisposable", 0.65, 1);
  },
  wisp_equilibrium: (c) => {
    boost(c, (c.m("outgoing") * B.hp) / B.maxHp);
    steady(c);
  },
  wisp_overcharge: (c) => {
    haste(c);
    amp(c, c.n("bonus_spell_amp"));
    c.factor("buffLink", 1.15);
  },
  wisp_tether: (c) => {
    regen(c);
    ally(c);
    c.factor("maintain", 0.85);
  },
  witch_doctor_voodoo_switcheroo: (c) => {
    // Use the same three hits and actual linked type as the damage scenario,
    // subtracting only the ordinary attacks replaced during transformation.
    const source = damageSource(c.owner, c.data.sources);
    if (!source) throw unavailable;
    const damage =
      c.n(other("witch_doctor_death_ward", "damage")) *
      B.hits *
      damageFactor(source.type);
    const replaced = (hit * t(c)) / B.attackTime;
    c.add("wardDelta", Math.max(0, damage - replaced), damage, replaced);
    c.factor("stationary", 0.75);
  },
  zuus_lightning_hands: (c) => {
    haste(c);
    const n =
      (c.n(other("zuus_arc_lightning", "arc_damage")) *
        c.n("arc_lightning_damage_pct")) /
      100;
    c.add("specialAttack", n * B.hits * mag, n, B.window, B.hits);
    attack(c);
  },
  chen_holy_persuasion: (c) => {
    const p = c.m("attackPct");
    c.add("buffWorker", (60 * phys * t(c) * p) / 100, p);
    c.factor("unitAcquire", 0.8);
  },
  death_prophet_witchcraft: (c) => {
    cd(c, c.m("cooldownPct"), B.cooling);
    steady(c);
  },
  lycan_apex_predator: (c) => {
    percent(c, c.m("outgoing"));
    steady(c);
    c.factor("nonHero", 0.6);
  },
  meepo_megameepo: (c) => {
    stats(c, c.m("statBonus") / 3);
    c.factor("buffStatUse", 1);
    c.factor("prerequisite", 0.75);
  },
};
