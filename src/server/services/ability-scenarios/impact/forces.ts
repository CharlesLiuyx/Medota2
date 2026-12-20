import { B } from "@/domain/ability-purpose/benchmark";
import { orb, other, rank } from "../formula";
import {
  everyAttack,
  constant,
  unavailable,
  type Context,
  type Rules,
} from "./common";

// 1 point = a 60 attack / 500 HP reference creep fighting for 20 seconds.
// When a unit has no published interval use 1 attack per second. A long-lived
// companion is compared over 60 seconds. Late reinforcements are not prepaid.
const attack = 60,
  hp = B.creepHp,
  pip = B.enemyAttack,
  permanent = 60;
function field(
  c: Context,
  n: number,
  damage: number,
  life: number,
  t?: number,
  interval: number = B.attackTime,
) {
  if (n <= 0 || interval <= 0 || (t !== undefined && t <= 0) || life < 0)
    throw unavailable;
  c.add("unitPower", (0.75 * damage) / interval / attack, damage, interval);
  c.add("unitHp", (0.25 * life) / hp, life);
  if (n !== 1) c.factor("unitGroup", n ** 0.8, n);
  const time = Math.min(t ?? permanent, permanent);
  if (t !== undefined && t > permanent) c.factor("unitHorizon", 1, t);
  c.factor(
    t === undefined ? "unitPermanent" : "unitStay",
    (2 * time) / (time + 20),
    time,
  );
}
function hits(c: Context, n: number) {
  c.factor("unitWall", 1, n);
  return n * pip;
}
function tower(c: Context, efficiency: number) {
  c.factor("unitTower", 0.85 + (0.15 * efficiency) / 100, efficiency);
}
function autonomous(c: Context) {
  c.factor("unitAim", 0.88);
}
function fixed(c: Context) {
  c.factor("unitFixed", 0.8);
}
function reference(c: Context) {
  c.factor("unitRef", 1);
}
function image(
  c: Context,
  n: number,
  output: number,
  incoming: number,
  t = c.m("unitTime"),
  extra = 0,
) {
  if (incoming <= 0) throw unavailable;
  field(c, n, (B.attack * output) / 100 + extra, (B.maxHp * 100) / incoming, t);
  c.factor("unitIllusion", 1, output, incoming);
}
function skeletons(c: Context, n: number) {
  const get = (k: string) => c.n(other("clinkz_wind_walk", k));
  field(
    c,
    n,
    (B.attack * get("damage_percent")) / 100,
    hits(c, get("skeleton_health_tooltip")),
    get("skeleton_duration"),
    get("attack_rate"),
  );
  tower(c, 100 - get("skeleton_building_damage_reduction"));
  fixed(c);
}
function bones(c: Context, n: number) {
  const get = (k: string) => c.n(other("skeleton_king_bone_guard", k));
  field(
    c,
    n,
    get("skeleton_damage_tooltip") + get("skeleton_bonus_hero_damage"),
    hp,
    get("skeleton_duration"),
  );
  reference(c);
  tower(c, 100 - get("skeleton_building_damage_reduction"));
  autonomous(c);
}
const replica = (c: Context) =>
  c.n(
    other("dark_seer_wall_of_replica", "tooltip_replica_total_damage_incoming"),
  );
const zombie = (c: Context) =>
  c.n(other("undying_tombstone", "zombie_damage_tooltip"));
function once(c: Context, damage: number, life: number) {
  const t = c.m("unitTime");
  c.add("unitSpecial", (0.75 * damage) / attack / 10, damage, 10);
  c.add("unitHp", (((0.25 * life) / hp) * 2 * t) / (t + 20), life);
  c.factor("duration", 1, t);
  autonomous(c);
}
export const forces: Rules = {
  arc_warden_tempest_double: (c) => {
    field(c, 1, B.attack, B.maxHp, c.m("unitTime"));
    c.factor("unitHero", 1);
  },
  beastmaster_summon_raptor: (c) => {
    field(
      c,
      c.m("count"),
      c.n("dive_damage"),
      c.m("unitHealth"),
      c.m("unitTime"),
      c.n("hawk_base_attack_interval"),
    );
    autonomous(c);
  },
  beastmaster_summon_razorback: (c) =>
    field(c, 1, c.m("unitAttack"), c.m("unitHealth"), c.m("unitTime")),
  beastmaster_summon_thunderhide: (c) =>
    field(
      c,
      1,
      c.m("unitAttack"),
      c.n("thunderhide_base_max_health"),
      undefined,
      B.window / B.hits,
    ),
  bex_cosmic_horrors: (c) => {
    field(
      c,
      c.m("count"),
      c.m("unitAttack"),
      c.m("unitHealth"),
      c.m("unitTime"),
    );
    autonomous(c);
    tower(c, c.n("building_damage_multiplier"));
    // Each target caught in the pool generates its own unit.
    c.aim({
      aim: "point",
      shape: "circle",
      size: "impact_radius",
      delay: "projectile_travel_time",
    });
  },
  bex_tendril: (c) => {
    field(
      c,
      1,
      c.n("damage"),
      hits(c, c.m("unitHits")),
      c.m("unitTime"),
      c.n("attack_rate_tooltip"),
    );
    autonomous(c);
    fixed(c);
  },
  brewmaster_primal_split: (c) => {
    const mean = (stat: string) =>
      ["earth", "fire", "storm"].reduce(
        (a, e) => a + c.n(rank("tooltip_" + e + "_brewling_" + stat)),
        0,
      ) / 3;
    field(c, 3, mean("damage"), mean("hp"), c.m("unitTime"));
    c.factor("unitSubstitute", 0.7);
  },
  broodmother_spawn_spiderlings: (c) => {
    const current = c.has("unitAttack");
    field(
      c,
      c.m("count"),
      current ? c.m("unitAttack") : 18.5 + c.n("damage_bonus"),
      c.m("unitHealth"),
      c.m("unitTime"),
    );
    if (!current) reference(c);
    c.factor("kill", 0.8);
  },
  chaos_knight_phantasm: (c) =>
    image(c, c.m("count"), c.m("illusion"), c.n("incoming_damage_tooltip")),
  chen_holy_persuasion: (c) => {
    const cap = c.m("count");
    field(c, 1, attack, hp);
    reference(c);
    c.factor("unitAll", 1 + 0.12 * (cap - 1), cap);
    c.factor("unitAcquire", 0.85);
  },
  clinkz_burning_army: (c) => skeletons(c, c.m("count")),
  clinkz_wind_walk: (c) => skeletons(c, c.m("count")),
  dark_seer_normal_punch: (c) => {
    image(
      c,
      1,
      c.n(other("dark_seer_wall_of_replica", "tooltip_outgoing")),
      replica(c),
    );
    c.factor("onHit", 0.9);
  },
  dark_seer_wall_of_replica: (c) => {
    image(c, 1, c.m("illusion"), replica(c), c.n("duration"));
    c.aim();
  },
  enchantress_enchant: (c) => {
    field(
      c,
      c.m("count"),
      attack + c.n("enchant_damage"),
      hp + c.n("enchant_health"),
      c.n("dominate_duration"),
    );
    reference(c);
    c.factor("unitAcquire", 0.85);
  },
  enigma_demonic_conversion: (c) => {
    field(
      c,
      c.m("count"),
      c.m("unitAttack"),
      c.m("unitHealth") + (B.hp * c.n("current_health_pct")) / 100,
      c.m("unitTime"),
    );
    const cost = c.n("AbilityHealthCost");
    c.factor("unitHpCost", 1 - (0.2 * cost) / (cost + 150), cost);
    c.factor("unitSplit", 1, c.n("split_attack_count"));
  },
  furion_force_of_nature: (c) =>
    field(
      c,
      c.m("count"),
      c.m("unitAttack"),
      c.m("unitHealth"),
      c.m("unitTime"),
    ),
  grimstroke_dark_portrait: (c) => {
    image(c, 1, c.m("illusion"), c.n("images_take_damage_percent_tooltip"));
    c.factor("immunity", 1.1);
  },
  hoodwink_decoy: (c) =>
    once(
      c,
      (c.n(other("hoodwink_sharpshooter", "max_damage")) *
        c.n("sharpshooter_damage_pct")) /
        100,
      hits(c, 1),
    ),
  invoker_forge_spirit: (c) =>
    field(
      c,
      Math.min(
        c.n(orb("extra_spirit_count_exort")),
        c.n(orb("extra_spirit_count_quas")),
      ),
      c.m("unitAttack"),
      c.n(orb("spirit_hp")),
      c.n(orb("spirit_duration")),
    ),
  life_stealer_infest: (c) => {
    field(c, c.m("count"), attack, hp + c.n("bonus_health"), B.window);
    reference(c);
    c.factor("unitSubstitute", 0.7);
    c.factor("unitAcquire", 0.85);
  },
  lone_druid_spirit_bear: (c) => {
    field(c, 1, B.attack, c.m("unitHealth"), undefined, c.n("bear_bat"));
    reference(c);
    c.factor("unitLink", 0.85);
  },
  lycan_summon_wolves: (c) =>
    field(
      c,
      c.m("count"),
      c.m("unitAttack"),
      c.m("unitHealth"),
      c.m("unitTime"),
      c.n(rank("wolf_bat")),
    ),
  meepo_divided_we_stand: (c) => {
    field(c, c.m("count"), B.attack, B.maxHp);
    c.factor("unitHero", 1);
    c.factor("unitLink", 0.65);
    c.use = constant;
  },
  monkey_king_wukongs_command: (c) => {
    field(
      c,
      Math.min(c.m("count"), B.units),
      B.attack,
      0,
      c.m("unitTime"),
      c.n("attack_speed"),
    );
    c.factor("unitAttackLimit", 1, c.m("count"), B.units);
    fixed(c);
    c.factor("unitEnemy", 0.85);
  },
  naga_siren_mirror_image: (c) =>
    image(
      c,
      c.m("count"),
      c.m("illusion"),
      c.n("tooltip_incoming_damage_total_pct"),
    ),
  phantom_lancer_doppelwalk: (c) => {
    image(
      c,
      c.n("illusion_2_amount"),
      100 + c.n("illusion_2_damage_out_pct"),
      100 + c.n("illusion_2_damage_in_pct"),
    );
    c.add("unitOne", ((0.25 * B.maxHp) / hp) * 0.35);
    c.factor("windup", 1 / (1 + c.n("delay") / 5), c.n("delay"));
  },
  phantom_lancer_juxtapose: (c) => {
    const chance = c.n("proc_chance_pct");
    image(
      c,
      Math.min(c.m("count"), (B.hits * chance) / 100),
      c.m("illusion"),
      c.n("tooltip_total_illusion_damage_in_pct"),
    );
    c.factor("chance", 1, chance);
    c.use = everyAttack;
    c.wait = B.hits * B.attackTime;
  },
  phantom_lancer_spirit_lance: (c) =>
    image(c, 1, c.m("illusion"), c.n("tooltip_illusion_total_damage_in_pct")),
  ringmaster_funhouse_mirror: (c) => {
    image(
      c,
      c.m("count"),
      (c.n("tooltip_damage_outgoing_melee") +
        c.n("tooltip_damage_outgoing_ranged")) /
        2,
      c.n("tooltip_damage_incoming_total_pct"),
    );
    c.factor("unitMixed", 1);
  },
  shadow_demon_disruption: (c) => {
    image(
      c,
      2,
      c.m("illusion"),
      c.n("tooltip_total_illusion_incoming_damage"),
      undefined,
      c.n("illusion_flat_damage"),
    );
    const t = c.n("disruption_duration");
    c.factor("windup", 1 / (1 + t / 10), t);
  },
  shadow_shaman_mass_serpent_ward: (c) => {
    field(
      c,
      c.m("count"),
      c.m("unitAttack"),
      hits(c, c.n("hits_to_destroy_tooltip")),
      c.m("unitTime"),
    );
    fixed(c);
  },
  shadow_shaman_urnaconda: (c) => {
    const get = (key: string) =>
      c.n(other("shadow_shaman_mass_serpent_ward", key));
    field(
      c,
      1,
      get("mega_ward_damage_tooltip"),
      hits(c, get("mega_ward_health_tooltip")),
      c.m("unitTime"),
    );
    fixed(c);
  },
  skeleton_king_bone_guard: (c) => {
    const n = Math.min(2, c.n("max_skeleton_charges"));
    bones(c, n);
    c.factor("unitCharges", 0.85, n);
  },
  skeleton_king_reincarnation: (c) => {
    bones(c, c.m("count"));
    c.wait = B.deathPeriod;
    c.factor("unitDeath", 0.6);
  },
  spectre_haunt: (c) => {
    image(c, 5, c.m("illusion"), c.n("tooltip_illusion_total_damage_incoming"));
    autonomous(c);
    c.factor("unitShared", 0.75);
  },
  spectre_shadow_step: (c) => {
    image(c, 1, c.m("illusion"), c.n("tooltip_illusion_total_damage_incoming"));
    autonomous(c);
  },
  terrorblade_conjure_image: (c) =>
    image(c, 1, c.m("illusion"), c.n("illusion_incoming_damage_total_tooltip")),
  terrorblade_reflection: (c) => {
    field(c, 1, (B.attack * c.m("illusion")) / 100, 0, c.m("unitTime"));
    c.area("range");
    autonomous(c);
  },
  tinker_deploy_turrets: (c) => {
    field(
      c,
      c.m("count"),
      c.n("missile_damage"),
      c.m("unitHealth"),
      c.m("unitTime"),
      c.n("missile_spawn_interval"),
    );
    fixed(c);
    autonomous(c);
  },
  undying_bite: (c) => {
    field(
      c,
      c.m("count"),
      zombie(c),
      hits(c, c.n("zombie_health")),
      c.n("creep_zombie_duration"),
    );
    c.factor("kill", 0.8);
  },
  undying_flesh_golem: (c) => {
    field(
      c,
      B.hits * c.n("spawn_zombie_on_attack"),
      zombie(c),
      hits(c, 1),
      c.m("unitTime"),
    );
    c.factor("onHit", 0.85);
    autonomous(c);
  },
  undying_tombstone: (c) => {
    const t = c.m("unitTime"),
      n = Math.ceil(t / c.n("zombie_interval")),
      durability = c.n("hits_to_destroy_tooltip");
    field(c, n, zombie(c), hits(c, 1), t / 2);
    c.factor(
      "unitAnchor",
      0.5 + (0.5 * durability) / (durability + 4),
      durability,
    );
    c.area("radius");
    fixed(c);
    autonomous(c);
  },
  venomancer_plague_ward: (c) => {
    field(c, 1, c.m("unitAttack"), c.m("unitHealth"), c.m("unitTime"));
    fixed(c);
  },
  visage_summon_familiars: (c) =>
    field(c, c.m("count"), c.m("unitAttack"), c.m("unitHealth")),
  warlock_eldritch_summoning: (c) => {
    once(c, c.n("imp_explode"), hits(c, 1));
    c.factor("kill", 0.8);
  },
  warlock_rain_of_chaos: (c) =>
    field(c, 1, c.m("unitAttack"), c.m("unitHealth"), c.m("unitTime")),
  weaver_the_swarm: (c) => {
    field(
      c,
      Math.min(B.units, c.m("count")),
      c.n("damage"),
      hits(c, c.n("destroy_attacks")),
      c.m("unitTime"),
      c.n("attack_rate"),
    );
    c.factor("unitAttackLimit", 1, c.m("count"), B.units);
    c.factor("unitShared", 0.75);
    autonomous(c);
  },
  witch_doctor_death_ward: (c) => {
    const t = c.m("unitTime");
    field(c, 1, c.m("unitAttack"), 0, t, 0.25);
    reference(c);
    fixed(c);
    c.factor("channel", 1 - (0.35 * t) / (t + 2), t);
  },
  chen_zealot: (c) => {
    field(c, c.m("count"), attack, hp);
    reference(c);
    c.wait = c.n("zealot_respawn_time");
  },
};
