import type { DamageType } from "@/domain/ability-purpose/ratings";
import { B } from "@/domain/ability-purpose/benchmark";
import {
  type Expr,
  hitSpan,
  unit,
  add,
  ceil,
  crit,
  curse,
  div,
  drain,
  floor,
  haste,
  max,
  mean,
  min,
  mul,
  orb,
  other,
  pct,
  rank,
  rising,
  series,
  sub,
  travelRatio,
} from "./formula";

export interface DamageRule {
  value:
    | Expr
    | Partial<Record<DamageType, Expr>>
    | { byHealth: (taken: number) => Expr };
  note: string;
  /** A positive trigger threshold is required, but is not a damage duration. */
  prerequisite?: Expr;
  /** Time delivering this damage, excluding windup, cooldown and recharge. Omit for a single burst. */
  span?: Expr;
}
export type DamageRules = Readonly<Record<string, DamageRule>>;

const selfHits = floor(div("debuff_duration", B.attackTime));
const splitterHalf = div(pct(B.targetMaxHp, "damage_pct"), 2);
const flurries = floor(
  div(
    add("duration", "time_between_flurries"),
    add(
      div(
        mul(B.attackTime, "charges_per_flurry"),
        haste("flurry_bonus_attack_speed"),
      ),
      "time_between_flurries",
    ),
  ),
);

// Owner-specific decisions. Never infer a formula from a translated parameter name.
export const damageRules: DamageRules = {
  abaddon_aphotic_shield: {
    value: "damage_absorb",
    note: "护盾破裂时目标在爆炸范围内，按护盾最大值计一次。",
  },
  abaddon_frostmourne: {
    value: mul("curse_dps", "curse_duration"),
    span: "curse_duration",
    note: "一次攻击附带完整诅咒，持续伤害只刷新不叠加。",
  },
  abyssal_underlord_firestorm: {
    value: add(
      mul("wave_damage", "wave_count"),
      mul(
        pct(B.targetMaxHp, "burn_damage"),
        floor(
          div(
            add(mul(sub("wave_count", 1), "wave_interval"), "burn_duration"),
            "burn_interval",
          ),
        ),
      ),
    ),
    span: add(mul(sub("wave_count", 1), "wave_interval"), "burn_duration"),
    note: "每波都命中，烧灼刷新到末波后，按目标最大生命值算。",
  },
  abyssal_underlord_pit_of_malice: {
    value: mul("pit_damage", ceil(div("pit_duration", "pit_interval"))),
    span: "pit_duration",
    note: "进入时命中一次，站满持续时间，按再次触发间隔计数。",
  },
  ancient_apparition_chilling_touch: {
    value: "damage",
    note: "一次强化攻击只计附加魔法伤害。",
  },
  antimage_mana_break: {
    value: pct(
      min(
        B.targetMana,
        add("mana_per_hit", pct(B.targetMaxMana, "mana_per_hit_pct")),
      ),
      "percent_damage_per_burn",
    ),
    note: "以目标当前魔法为上限，按实际损毁量折算一次附伤。",
  },
  antimage_mana_void: {
    value: mul(B.targetMissingMana, "mana_void_damage_per_mana"),
    note: "目标缺失 500 点魔法，只计主目标。",
  },
  axe_counter_helix: {
    value: "damage",
    prerequisite: mul("trigger_attacks", B.attackTime),
    note: "每秒受到一次攻击，满触发次数结算一次反击。",
  },
  bane_fiends_grip: {
    value: mul("fiend_grip_damage", "AbilityChannelTime"),
    span: "AbilityChannelTime",
    note: "按每秒伤害持续完整引导，吸魔不额外折算。",
  },
  batrider_smoldering_resin: {
    value: mul(pct(B.attack, "tick_attack_damage_pct"), "total_ticks"),
    span: mul("total_ticks", "tick_rate"),
    note: "一层树脂持续至结束，每跳按攻击力折算。",
  },
  beastmaster_summon_raptor: {
    value: mul(
      "hawk_count",
      "dive_damage",
      floor(div("duration", "hawk_base_attack_interval")),
    ),
    span: "duration",
    note: "所有战鹰按基础攻击间隔俯冲同一目标，不计额外攻速。",
  },
  beastmaster_wild_axes: {
    value: mul("axe_damage", 2),
    note: "两把斧头各命中一次，不另叠加增伤。",
  },
  bex_madness: {
    value: {
      physical: mul(pct(B.enemyAttack, "attack_damage_pct"), selfHits),
      magical: mul("bonus_magic_damage", selfHits),
    },
    prerequisite: mul(ceil(div("max_madness", "madness_on_hit")), B.attackTime),
    span: "debuff_duration",
    note: "仅靠普攻积满疯狂。附近没有友军，按每秒一次自击。",
  },
  bloodseeker_rupture: {
    value: add(pct(B.targetHp, "hp_pct"), pct(B.travel, "movement_damage_pct")),
    span: div(B.travel, B.speed),
    note: "按当前生命结算初始伤害，随后平稳移动 600 距离。",
  },
  bounty_hunter_jinada: {
    value: "bonus_damage",
    note: "一次触发只计额外攻击伤害。",
  },
  brewmaster_cinder_brew: {
    value: add("barrel_impact_damage", "total_ignite_damage"),
    span: add("duration", "extra_duration"),
    note: "酒桶直接命中后被点燃一次，不计引燃技能伤害。",
  },
  bristleback_bristleback: {
    value: other("bristleback_quill_spray", "quill_base_damage"),
    prerequisite: mul(
      B.attackTime,
      ceil(
        div(
          "quill_release_threshold",
          sub(B.enemyAttack, pct(B.enemyAttack, "back_damage_reduction")),
        ),
      ),
    ),
    note: "背后每秒受一次攻击，减伤后累积到阈值，触发一轮无叠层刺针。",
  },
  bristleback_prickly: {
    value: pct(B.attack, "amp_pct"),
    note: "命中身后英雄一次，只计加深的伤害。",
  },
  centaur_double_edge: {
    value: add("edge_damage", pct(B.str, "strength_damage")),
    note: "基础伤害加力量加成，不抵扣自伤。",
  },
  centaur_return: {
    value: add("return_damage", pct(B.str, "return_damage_str")),
    note: "受到一次英雄普攻，反弹固定值与力量加成。",
  },
  centaur_stampede: {
    value: mul(B.str, "strength_damage"),
    note: "目标只承受一次力量倍数伤害。",
  },
  chaos_knight_chaos_bolt: {
    value: mean("damage_min", "damage_max"),
    note: "随机伤害取上下限中点。",
  },
  chaos_knight_chaos_strike: {
    value: pct(crit(mean("crit_min", "crit_max")), "chance"),
    note: "暴击倍率取中点，按触发概率折算每次攻击的额外伤害。",
  },
  clinkz_searing_arrows: {
    value: "damage_bonus",
    note: "只计本体一箭的额外伤害。",
  },
  crystal_maiden_freezing_field: {
    value: mul("damage", min(B.hits, "num_explosions")),
    span: "AbilityChannelTime",
    note: "随机落点按单个目标命中 3 次，受爆炸总数限制。",
  },
  dark_seer_wall_of_replica: {
    value: "wall_damage",
    note: "一名英雄穿墙一次，复制体的后续攻击单独结算。",
  },
  dark_willow_bedlam: {
    value: mul(
      "attack_damage",
      floor(div("roaming_duration", "attack_interval")),
    ),
    span: "roaming_duration",
    note: "目标始终在攻击范围内，每个完整间隔攻击一次。",
  },
  dark_willow_bramble_maze: {
    value: mul("damage_per_tick", floor(div("latch_duration", B.tick))),
    span: "latch_duration",
    note: "只触发一丛荆棘，未给出跳伤间隔，基准取 0.5 秒。",
  },
  dark_willow_shadow_realm: {
    value: "damage",
    note: "蓄满后攻击一次，仅计额外伤害。",
  },
  dawnbreaker_celestial_hammer: {
    value: add(
      mul("hammer_damage", 2),
      mul("burn_damage", "flare_debuff_duration"),
    ),
    span: "flare_debuff_duration",
    note: "战锤往返各命中一次，目标全程留在火径上。",
  },
  dawnbreaker_fire_wreath: {
    value: add(
      mul(B.attack, "total_attacks"),
      mul("swipe_damage", sub("total_attacks", 1)),
      "smash_damage",
    ),
    span: "duration",
    note: "所有攻击均命中，末次用砸击加成替代挥击加成。",
  },
  dawnbreaker_luminosity: {
    value: crit("bonus_damage"),
    prerequisite: mul(add("attack_count", 1), B.attackTime),
    note: "先打满所需次数，下一击只计暴击增量。",
  },
  dawnbreaker_solar_guardian: {
    value: add(
      "land_damage",
      mul(
        "base_damage",
        floor(
          div(add("AbilityChannelTime", "airtime_duration"), "pulse_interval"),
        ),
      ),
    ),
    span: add("AbilityChannelTime", "airtime_duration"),
    note: "按引导与滞空的完整脉冲数，加一次落地伤害。",
  },
  death_prophet_exorcism: {
    value: mul("average_damage", "spirits", B.hits),
    span: "AbilityDuration",
    note: "恶灵往返受路径影响，每只按 3 次有效命中，取平均攻击力。",
  },
  death_prophet_witchcraft: {
    value: mul(pct(B.attack, "attack_damage_pct"), "spirits"),
    note: "一次普攻触发恶灵，按继承攻击力结算一次。",
  },
  disruptor_electromagnetic_repulsion: {
    value: mul(B.int, "damage_per_int"),
    prerequisite: mul(
      ceil(div("damage_threshold", B.enemyAttack)),
      B.attackTime,
    ),
    note: "近身受击达到阈值，按智力倍率结算一次。",
  },
  disruptor_glimpse: {
    value: max(
      "min_damage",
      min("max_damage", pct(B.travel, "damage_to_distance_pct")),
    ),
    note: "目标回退 600 距离，结果受技能上下限限制。",
  },
  disruptor_static_storm: {
    value: mul(div("damage_max", 2), "duration"),
    span: "duration",
    note: "伤害从低到高，按线性增长到最大每秒伤害估算。",
  },
  doom_bringer_infernal_blade: {
    value: mul(
      add("burn_damage", pct(B.targetMaxHp, "burn_damage_pct")),
      "burn_duration",
    ),
    span: "burn_duration",
    note: "单次点燃，每秒计基础值和最大生命加成。",
  },
  doom_bringer_lvl_pain: {
    value: pct(
      mul(B.attack, floor(div("damage_debuff_duration", B.attackTime))),
      "bonus_damage_pct_base",
    ),
    note: "目标 15 级，未触发等级加成。诅咒期间每秒普攻一次。",
  },
  dragon_knight_elder_dragon_form: {
    value: mul(rank("corrosive_damage_per_second"), rank("corrosive_duration")),
    span: rank("corrosive_duration"),
    note: "变龙后命中一次，计算一层完整腐蚀，排除额外变身等级。",
  },
  dragon_knight_wyrms_wrath: {
    value: "magic_damage",
    note: "一次攻击的额外魔法伤害。",
  },
  drow_ranger_frost_arrows: {
    value: "damage",
    note: "一支霜冻之箭的附加伤害。",
  },
  drow_ranger_multishot: {
    value: mul(pct(B.attack, "arrow_damage_pct"), "wave_count"),
    span: "AbilityChannelTime",
    note: "每波只计一支箭命中，不把扇形的箭数全部相乘。",
  },
  earth_spirit_rolling_boulder: {
    value: add("damage", pct(B.str, "damage_str")),
    note: "命中一名英雄，计基础值和力量加成。",
  },
  earthshaker_aftershock: {
    value: "aftershock_damage",
    note: "近身每 5 秒施法一次，只计余震。",
  },
  earthshaker_slugger: {
    value: add(
      "projectile_body_damage_hero",
      pct(B.targetMaxHp, "projectile_body_damage_additional_percent_health"),
    ),
    note: "每 5 秒用一具 2000 生命上限的英雄尸体击中目标一次。",
  },
  elder_titan_earth_splitter: {
    value: { physical: splitterHalf, magical: splitterHalf },
    note: "按最大生命值计算，物理和魔法各占一半。",
  },
  elder_titan_echo_stomp: {
    value: { physical: "stomp_damage", magical: "stomp_damage" },
    note: "本体与游魂的践踏范围重合，各命中一次。",
  },
  ember_spirit_fire_remnant: {
    value: "damage",
    note: "消耗并引爆一个残焰。",
  },
  ember_spirit_immolation: {
    value: mul("damage", B.window),
    span: B.window,
    note: "目标在光环内持续 5 秒。",
  },
  ember_spirit_sleight_of_fist: {
    value: add(B.attack, "bonus_hero_damage"),
    note: "无额外装备，一次主动攻击加对英雄额外伤害。",
  },
  enchantress_impetus: {
    value: pct(min(B.travel, "distance_cap"), "distance_damage_pct"),
    note: "按 600 距离计算一击的额外伤害，受距离上限限制。",
  },
  enigma_midnight_pulse: {
    value: {
      byHealth: (taken) =>
        drain("base_damage", "damage_percent", "duration", "tick_rate", taken),
    },
    span: "duration",
    note: "每跳按间隔折算基础值和当前生命比例，再扣减生命，最低为零。",
  },
  faceless_void_time_dilation: {
    value: mul(add(1, B.cooling), "damage_per_stack", "duration"),
    span: "duration",
    note: "一个基础层，另有两个技能全程处于冷却。",
  },
  faceless_void_time_lock: {
    value: {
      physical: pct(B.attack, "chance_pct"),
      magical: pct("bonus_damage", "chance_pct"),
    },
    note: "按触发率折算额外攻击和附伤，不递归触发。",
  },
  gyrocopter_call_down: {
    value: "damage",
    note: "目标停在第一波中心，后续落点移开，只计一波。",
  },
  hoodwink_acorn_shot: {
    value: add("acorn_shot_damage", pct(B.attack, "base_damage_pct")),
    note: "单目标只计首击和攻击力比例，不发生弹回。",
  },
  huskar_burning_spear: {
    value: mul("burn_damage", "duration"),
    span: "duration",
    note: "一支矛的独立基础烧灼，不计强化分支。多次烧灼可叠加。",
  },
  huskar_life_break: {
    value: mul(B.targetHp, "health_damage"),
    note: "目标当前 1000 生命，按技能的小数系数计算一次。",
  },
  invoker_chaos_meteor: {
    value: add(
      mul(orb("main_damage"), B.hits),
      mul(orb("burn_dps"), "burn_duration"),
    ),
    span: add(mul(sub(B.hits, 1), "damage_interval"), "burn_duration"),
    note: "按元素等级取值，陨石命中 3 次，烧灼完整结算一次。",
  },
  invoker_cold_snap: {
    value: mul(
      orb("freeze_damage"),
      ceil(div(orb("duration"), max(orb("freeze_cooldown"), B.attackTime))),
    ),
    span: orb("duration"),
    note: "初始触发一次，随后按每秒受击和冻结内置冷却触发。",
  },
  invoker_deafening_blast: {
    value: orb("damage"),
    note: "按火元素等级，单道声波命中。",
  },
  invoker_emp: {
    value: pct(min(orb("mana_burned"), B.targetMana), "damage_per_mana_pct"),
    note: "雷元素决定损毁量，最多损毁目标当前 500 点魔法。",
  },
  invoker_ice_wall: {
    value: mul(orb("damage_per_second"), orb("duration")),
    span: orb("duration"),
    note: "冰与火采用相同基准等级，目标全程接触冰墙。",
  },
  invoker_sun_strike: {
    value: orb("damage"),
    note: "按火元素等级取值，仅一个目标承受全部伤害。",
  },
  invoker_tornado: {
    value: add("base_damage", orb("wex_damage")),
    note: "按雷元素等级计算一次落地伤害。",
  },
  jakiro_double_trouble: {
    value: max(
      0,
      sub(
        mul(sub(B.attack, pct(B.attack, "attack_damage_reduction")), 2),
        B.attack,
      ),
    ),
    note: "两次减伤后的攻击减去一次普通攻击。无格挡与攻击特效时净增量可为零。",
  },
  juggernaut_blade_dance: {
    value: pct(crit("blade_dance_crit_mult"), "blade_dance_crit_chance"),
    note: "按暴击概率折算单次普攻的额外伤害。",
  },
  juggernaut_omni_slash: {
    value: mul(
      add(B.attack, "bonus_damage"),
      ceil(
        mul(
          div("duration", B.attackTime),
          "attack_rate_multiplier",
          haste("bonus_attack_speed"),
        ),
      ),
    ),
    span: "duration",
    note: "单目标首斩立即命中，基准攻速 100，计入攻速加成和斩击频率。",
  },
  kez_echo_slash: {
    value: mul(
      add("echo_base_damage", pct(B.attack, "katana_echo_damage")),
      "katana_strikes",
    ),
    span: hitSpan("katana_strikes", "strike_interval"),
    note: "本次和回音均命中，每击计基础值与攻击比例。",
  },
  kez_falcon_rush: {
    value: mul(
      pct(B.attack, "base_echo_damage"),
      floor(div("duration", B.attackTime)),
    ),
    span: "duration",
    note: "每秒一次普通攻击，全程只计重复攻击增量。",
  },
  kez_grappling_claw: {
    value: B.attack,
    note: "抓钩命中英雄，落地额外发动一次正常攻击。",
  },
  kez_kazurai_katana: {
    value: mul(
      pct(B.attack, "katana_bleed_attack_damage_pct"),
      "katana_bleed_duration",
    ),
    span: "katana_bleed_duration",
    note: "一层独立流血持续到结束，不主动引爆，不受主动冷却限制。",
  },
  kez_raptor_dance: {
    value: mul(
      add("base_damage", pct(B.targetMaxHp, "max_health_damage_pct")),
      "strikes",
    ),
    span: hitSpan("strikes", "strike_interval"),
    note: "所有斩击命中同一英雄，每击计目标最大生命比例。",
  },
  kez_shodo_sai: {
    value: pct(crit("base_crit_pct"), "sai_proc_vuln_chance"),
    note: "无招架印记，按被动暴击概率计算每击增量。",
  },
  kunkka_tidebringer: {
    value: "damage_bonus",
    note: "仅计主目标的额外攻击力，分裂不会再次命中主目标。",
  },
  largo_croak_of_genius: {
    value: pct(B.spell, "damage_portion_pct"),
    note: "友军技能造成一次 300 点伤害，仅计回响部分。",
  },
  largo_song_fight_song: {
    value: add("burst_damage", pct(B.attack, "magic_damage_bonus")),
    note: "一次乐曲加一次受益攻击的魔法附伤。",
  },
  legion_commander_moment_of_courage: {
    value: B.attack,
    prerequisite: mul("trigger_attacks", B.attackTime),
    note: "持续对攻，受击满所需次数后额外反击一次。",
  },
  leshrac_pulse_nova: {
    value: mul("damage", B.window),
    span: B.window,
    note: "魔法充足，连续开启 5 秒，每秒一次脉冲。",
  },
  life_stealer_feast: {
    value: pct(B.targetMaxHp, "hp_damage_percent"),
    note: "每次攻击仅计按最大生命值造成的附加伤害。",
  },
  lina_slow_burn: {
    value: pct(B.spell, "burn_damage_pct"),
    span: "burn_duration",
    note: "每 5 秒施放一个 300 点伤害的技能，仅计额外烧灼总量。",
  },
  lone_druid_entangle: {
    value: mul("damage", "entangle_duration"),
    prerequisite: mul("hits_required", B.attackTime),
    span: "entangle_duration",
    note: "单人连续普攻叠满一次，按每秒伤害乘缠绕时长。",
  },
  luna_eclipse: {
    value: mul(
      other("luna_lucent_beam", "beam_damage"),
      min("beams", "hit_count"),
    ),
    span: hitSpan(min("beams", "hit_count"), "beam_interval"),
    note: "月光取所选等级，按单个英雄可承受的光束上限结算。",
  },
  luna_lunar_orbit: {
    value: mul(
      pct(B.attack, "rotating_glaives_collision_damage"),
      min(B.hits, "rotating_glaives"),
    ),
    span: "rotating_glaives_duration",
    note: "按攻击力折算碰撞，最多命中 3 次且不超过月刃数。",
  },
  luna_moon_glaive: {
    value: pct(B.attack, sub(100, "damage_reduction_percent")),
    note: "对一个相邻英雄只计第一次弹跳，扣除弹跳衰减。",
  },
  lycan_pack_hunter: {
    value: pct(B.attack, "bonus_damage"),
    note: "目标已有 1 层标记，仅计本次额外伤害。",
  },
  lycan_shapeshift: {
    value: mul(
      pct(crit("crit_multiplier"), "crit_chance"),
      floor(div("duration", B.attackTime)),
    ),
    span: "duration",
    note: "仅计本体变身期间各次攻击的暴击增量期望。",
  },
  lycan_summon_wolves: {
    value: mul(
      "wolf_count",
      rank("wolf_damage"),
      floor(div("wolf_duration", rank("wolf_bat"))),
    ),
    span: "wolf_duration",
    note: "两狼存活到期，按当前召狼等级的攻击间隔连续攻击，不提前重召。",
  },
  magnataur_empower: {
    value: mul(
      pct(B.attack, "bonus_damage_pct"),
      floor(div("empower_duration", B.attackTime)),
    ),
    span: "empower_duration",
    note: "对一名友军施放，只计对主目标的攻击加成，持续期内不重复覆盖。",
  },
  magnataur_skewer: {
    value: add("skewer_damage", pct(B.travel, "damage_distance_pct")),
    note: "拖行 600 距离，计基础伤害与距离加成。",
  },
  marci_unleash: {
    value: {
      physical: mul(B.attack, "charges_per_flurry", flurries),
      magical: mul("pulse_damage", flurries),
    },
    span: "duration",
    note: "按加速后的出拳耗时与组间间隔计算完整连技，每组计一次脉冲。",
  },
  mars_gods_rebuke: {
    value: pct(add(B.attack, "bonus_damage_vs_heroes"), "crit_mult"),
    note: "一次对英雄的强制攻击，先加对英雄攻击力再计算暴击。",
  },
  meepo_ransack: {
    value: "health_steal_heroes",
    note: "只算本体每次攻击窃取的英雄生命值。",
  },
  mirana_arrow: {
    value: add(
      "AbilityDamage",
      mul("arrow_bonus_damage", travelRatio("arrow_max_stunrange")),
    ),
    note: "飞行 600 距离，额外伤害按最大眩晕距离的占比估算。",
  },
  mirana_celestial_quiver: {
    value: "bonus_damage",
    note: "消耗 1 次能量的额外伤害。",
  },
  monkey_king_boundless_strike: {
    value: add(pct(B.attack, "strike_crit_mult"), "strike_flat_damage"),
    note: "一次基于攻击力的暴击，加上固定额外伤害。",
  },
  morphling_adaptive_strike_agi: {
    value: add("damage_base", mul(B.agi, mean("damage_min", "damage_max"))),
    note: "力量与敏捷相同，敏捷系数按上下限中点估算。",
  },
  muerta_gunslinger: {
    value: pct(B.attack, "double_shot_chance"),
    note: "只有一个目标，第二枪按触发概率折算期望。",
  },
  muerta_the_calling: {
    value: mul("damage", min(B.hits, "num_revenants")),
    span: "duration",
    note: "穿过至多 3 个不同亡魂，各结算一次。",
  },
  naga_siren_rip_tide: {
    value: "damage",
    prerequisite: mul("hits", B.attackTime),
    note: "只计本体连续攻击触发的一次激流。",
  },
  necrolyte_heartstopper_aura: {
    value: mul(pct(B.targetMaxHp, "aura_damage"), B.window),
    span: B.window,
    note: "在光环内停留 5 秒，按最大生命值计算生命流失。",
  },
  necrolyte_reapers_scythe: {
    value: mul(B.targetMissingHp, "damage_per_health"),
    note: "结算时目标已损失 1,000 生命。",
  },
  nevermore_requiem: {
    value: mul(
      "AbilityDamage",
      min(B.hits, floor(div("max_soul_release", "requiem_soul_conversion"))),
    ),
    note: "灵魂充足，近距离最多命中 3 道，受灵魂转化数量限制。",
  },
  night_stalker_crippling_fear: {
    value: mul("dps", "duration_day"),
    span: "duration_day",
    note: "按白天全程处在恐惧范围内计算。",
  },
  nyx_assassin_jolt: {
    value: pct(B.targetMaxMana, "max_mana_as_damage_pct"),
    note: "以目标最大魔法 1,000 计算，损魔单独处理。",
  },
  nyx_assassin_spiked_carapace: {
    value: pct(B.spell, "damage_reflect_pct"),
    note: "同一敌人造成一次 300 点技能伤害，只反弹一次。",
  },
  nyx_assassin_vendetta: {
    value: "bonus_damage",
    note: "以普攻打破隐身，只计一次破隐额外伤害。",
  },
  obsidian_destroyer_arcane_orb: {
    value: pct(
      sub(B.mana, pct(B.mana, "mana_cost_percentage")),
      "mana_pool_damage_pct",
    ),
    note: "从 750 当前魔法扣除本次百分比耗魔，再计算附伤。",
  },
  obsidian_destroyer_sanity_eclipse: {
    value: add(
      "base_damage",
      mul(sub(B.maxMana, B.targetMaxMana), "damage_multiplier"),
    ),
    note: "基础伤害加双方最大魔法差 500 对应的伤害。",
  },
  omniknight_hammer_of_purity: {
    value: add("bonus_damage", pct(B.attack, "base_damage")),
    note: "仅计固定额外伤害和基础攻击力加成。",
  },
  pangolier_gyroshell: {
    value: mul(
      pct(B.attack, "damage_pct"),
      min(B.hits, ceil(div("duration", "stun_duration"))),
    ),
    span: "duration",
    note: "按技能说明的总攻击力比例，每次眩晕结束后再撞，至多 3 次。",
  },
  pangolier_swashbuckle: {
    value: mul("damage", "strikes"),
    span: hitSpan("strikes", "attack_interval"),
    note: "全部刺击命中同一英雄，每击使用技能给出的伤害。",
  },
  phantom_assassin_coup_de_grace: {
    value: pct(crit("crit_bonus"), "crit_chance"),
    note: "连续普攻，按普通攻击获取致命专注的概率计算暴击增量。",
  },
  phantom_assassin_phantom_strike: {
    value: mul(
      B.attack,
      add(1, pct(div("duration", B.attackTime), "bonus_attack_speed")),
    ),
    span: "duration",
    note: "突袭敌人时的首击，加上持续期内因攻速提升增加的攻击期望。",
  },
  phantom_assassin_stifling_dagger: {
    value: add("base_damage", pct(B.attack, "attack_factor_tooltip")),
    note: "匕首命中一次，按面板攻击比例加固定伤害。",
  },
  phoenix_dying_light: {
    value: mul(pct(B.missingHp, "damage_pct"), B.window),
    span: B.window,
    note: "自身缺失 1,000 生命，敌人在范围内停留 5 秒。",
  },
  phoenix_fire_spirits: {
    value: mul(
      "damage_per_second",
      "duration",
      min(B.hits, "spirit_count", floor(div("spirit_duration", "duration"))),
    ),
    span: mul(
      "duration",
      min(B.hits, "spirit_count", floor(div("spirit_duration", "duration"))),
    ),
    note: "依次发射，上一轮烧灼结束后才命中下一只，最多 3 只。",
  },
  phoenix_sun_ray: {
    value: mul(
      add("base_damage", pct(B.targetMaxHp, div("hp_perc_damage", 2))),
      "AbilityDuration",
    ),
    span: "AbilityDuration",
    note: "全程照射。百分比伤害按从零线性递增到面板值的平均值估算。",
  },
  primal_beast_pulverize: {
    value: series(
      "damage",
      "bonus_damage_per_hit",
      floor(div("channel_time", "interval")),
    ),
    span: "channel_time",
    note: "按完整间隔计算捶击次数，第二击起逐次增加伤害。",
  },
  primal_beast_trample: {
    value: mul(
      add("base_damage", pct(B.attack, "attack_damage")),
      floor(div(B.travel, "step_distance")),
    ),
    span: div(B.travel, B.speed),
    note: "移动 600 距离，每跨过一个完整步距命中一次。",
  },
  pudge_dismember: {
    value: mul(
      add("dismember_damage", mul(B.str, "strength_damage")),
      "AbilityChannelTime",
    ),
    span: "AbilityChannelTime",
    note: "每秒基础伤害加力量系数，持续完整施法时间。",
  },
  pudge_rot: {
    value: mul("rot_damage", B.window),
    span: B.window,
    note: "敌人在腐烂范围内停留 5 秒，仅计对敌伤害。",
  },
  pugna_nether_ward: {
    value: mul(
      add("base_damage", mul(B.castMana, "mana_multiplier")),
      floor(div("AbilityDuration", B.window)),
    ),
    span: "AbilityDuration",
    note: "守卫存活到期，目标每 5 秒施放一个消耗 100 魔法的技能。",
  },
  razor_plasma_field: {
    value: mul(
      2,
      add(
        "damage_min",
        mul(sub("damage_max", "damage_min"), travelRatio("radius")),
      ),
    ),
    span: "total_ability_time",
    note: "目标在 600 距离，按半径线性插值，扩张和收缩各命中一次。",
  },
  razor_storm_surge: {
    value: "strike_damage",
    note: "每 5 秒受一次指向性技能，触发一发必定命中的闪电。",
  },
  riki_blink_strike: {
    value: add(B.attack, "bonus_damage"),
    note: "对敌方英雄发动一次附带额外伤害的攻击。",
  },
  riki_innate_backstab: {
    value: mul(B.agi, "damage_multiplier"),
    note: "从背后攻击一次，仅计敏捷折算的额外伤害。",
  },
  riki_tricks_of_the_trade: {
    value: mul("attack_damage", "attack_count"),
    span: "AbilityChannelTime",
    note: "每轮命中同一英雄，使用固定攻击力，不叠加背刺。",
  },
  ringmaster_impalement: {
    value: add(
      "damage_impact",
      mul(pct(B.targetMaxHp, "bleed_health_pct"), "bleed_duration"),
    ),
    span: "bleed_duration",
    note: "一把匕首的即时伤害与完整英雄流血。",
  },
  sandking_caustic_finale: {
    value: add(
      "caustic_finale_damage_flat",
      pct(B.targetMaxHp, "caustic_finale_damage_pct"),
    ),
    note: "每 5 秒有一名最大生命 2,000 的染毒单位死亡，爆炸命中另一个目标。",
  },
  sandking_scorpion_strike: {
    value: add(B.attack, "attack_damage"),
    note: "普通区域命中一次，计自身攻击力和额外伤害，不计正中心加成。",
  },
  shadow_demon_disseminate: {
    value: pct(B.spell, "damage_reflection_pct"),
    note: "敌方目标承受一次 300 伤害，只计自身受到的额外散播伤害。",
  },
  shredder_chakram: {
    value: add(mul("pass_damage", 2), mul("damage_per_second", B.window)),
    span: B.window,
    note: "飞出和收回各命中一次，在目标处停留 5 秒。",
  },
  silencer_glaives_of_wisdom: {
    value: pct(B.int, "intellect_damage_pct"),
    note: "以 100 智力结算本次附伤，不预先堆叠偷取的智力。",
  },
  silencer_last_word: {
    value: add("damage", mul(sub(B.int, B.enemyInt), "int_multiplier")),
    note: "目标触发一次遗言，双方智力分别为 100 和 75。",
  },
  skeleton_king_mortal_strike: {
    value: crit("crit_mult"),
    note: "冷却完毕后的额外暴击伤害，扣除原有普攻。",
  },
  skywrath_mage_arcane_bolt: {
    value: mul(
      add("bolt_damage", mul(B.int, "int_multiplier")),
      "total_bolt_count",
    ),
    span: hitSpan("total_bolt_count", "secondary_bolt_interval"),
    note: "以 100 智力计算每发伤害，乘本次发射数。",
  },
  slardar_bash: {
    value: "bonus_damage",
    prerequisite: mul(add("attack_count", 1), B.attackTime),
    note: "完成计数后下一击重击，只算额外伤害。",
  },
  snapfire_lil_shredder: {
    value: mul(add("damage", pct(B.attack, "damage_pct")), "buffed_attacks"),
    span: div(
      mul("base_attack_time", "buffed_attacks"),
      haste("attack_speed_bonus"),
    ),
    note: "全部强化攻击命中同一英雄，使用固定伤害和攻击力系数。",
  },
  snapfire_mortimer_kisses: {
    value: add(
      mul("damage_per_impact", min("projectile_count", B.hits)),
      mul("burn_damage", add("burn_ground_duration", "burn_linger_duration")),
    ),
    span: add("burn_ground_duration", "burn_linger_duration"),
    note: "最多命中 3 个火团，重叠炎洼按一轮完整地面烧灼和余焰计算。",
  },
  sniper_assassinate: {
    value: {
      physical: pct(B.attack, "attack_factor_tooltip"),
      magical: "damage",
    },
    note: "一发子弹包含一次攻击和技能伤害。",
  },
  sniper_headshot: {
    value: pct("damage", "proc_chance"),
    note: "单次普攻额外爆头伤害按触发概率折算。",
  },
  sniper_keen_scope: {
    value: pct(
      B.attack,
      mul(
        floor(div(B.travel, "bonus_damage_distance")),
        "bonus_damage_for_range",
      ),
    ),
    note: "相距 600，每跨过一个完整距离档增加攻击伤害。",
  },
  spectre_desolate: {
    value: "bonus_damage",
    note: "本体攻击落单英雄一次，只计荒芜附伤。",
  },
  spectre_dispersion: {
    value: pct(B.enemyAttack, "damage_reflection_pct"),
    note: "敌人在无衰减的近身范围内，每秒打入一次 150 点攻击。",
  },
  spirit_breaker_greater_bash: {
    value: pct(pct(B.speed, "damage"), "chance_pct"),
    note: "以 350 移速估算重击，按触发概率折算。",
  },
  storm_spirit_ball_lightning: {
    value: mul("AbilityDamage", floor(div(B.travel, 100))),
    note: "以 600 距离飞行，每 100 距离增加一档伤害，每 5 秒飞行一次。",
  },
  storm_spirit_overload: {
    value: "overload_damage",
    note: "每 5 秒施法一次，下一次普攻击中并消耗电荷。",
  },
  sven_great_cleave: {
    value: pct(B.attack, "great_cleave_damage"),
    note: "只计一名次要目标受到的分裂伤害。",
  },
  techies_mutually_assured_destruction: {
    value: add("base_damage", pct(B.maxMana, "max_mana_pct_as_damage")),
    note: "以自身最大魔法 1,500 计算一次阵亡爆炸，阵亡事件按每 60 秒一次。",
  },
  templar_assassin_meld: {
    value: "bonus_damage",
    note: "每次隐匿后立即破隐攻击，只计额外伤害。",
  },
  templar_assassin_psi_blades: {
    value: pct(B.attack, "attack_spill_pct"),
    note: "只计主目标身后第一个单位受到的飞溅。",
  },
  tidehunter_anchor_smash: {
    value: add(B.attack, "attack_damage"),
    note: "一次锚击的正常攻击力加技能攻击力。",
  },
  tinker_march_of_the_machines: {
    value: mul("damage", min(B.hits, mul("machines_per_sec", "duration"))),
    span: "duration",
    note: "单个目标最多撞上 3 个机器人，不超过实际生成总数。",
  },
  tiny_toss_tree: {
    value: add(B.attack, "bonus_damage"),
    note: "扔树触发一次攻击。",
  },
  tiny_tree_grab: {
    value: mul("bonus_damage", "attack_count"),
    span: mul(B.attackTime, "attack_count"),
    note: "用完所有强化攻击，每秒一次，仅计主目标额外伤害。",
  },
  treant_leech_seed: {
    value: "leech_damage",
    note: "每次种下种子只计一次额外伤害，治疗脉冲另计。",
  },
  tusk_walrus_punch: {
    value: add(crit("crit_multiplier"), "bonus_damage"),
    note: "下次普攻计暴击增量与固定额外伤害。",
  },
  undying_soul_rip: {
    value: mul("damage_per_unit", min(B.units, "max_units")),
    note: "附近有 3 个可供抽取的单位，按技能上限截断。",
  },
  ursa_fury_swipes: {
    value: series("damage_per_stack", "damage_per_stack", B.hits),
    span: mul(B.hits, B.attackTime),
    note: "从零层连续攻击 3 次，依次按 1、2、3 层计算附加伤害。",
  },
  venomancer_noxious_plague: {
    value: add(
      "impact_damage",
      mul(pct(B.targetMaxHp, "damage_per_second"), "debuff_duration"),
    ),
    span: "debuff_duration",
    note: "只算最初目标受到的冲击和全程最大生命值伤害。",
  },
  venomancer_plague_ward: {
    value: mul("ward_base_damage", floor(div("duration", B.attackTime))),
    span: "duration",
    note: "守卫存活到期，按基准每秒 1 次攻击，仅计守卫自身普攻。",
  },
  venomancer_poison_sting: {
    value: mul("damage", "duration"),
    span: "duration",
    note: "一次攻击造成完整毒刺，刷新持续时间时不重复计伤。",
  },
  viper_corrosive_skin: {
    value: mul("damage", "duration"),
    span: "duration",
    note: "被同一个敌人伤害后触发整轮腐蚀，不重复叠加。",
  },
  viper_nethertoxin: {
    value: add(
      mul(mean("min_damage", "max_damage"), min("duration", "max_duration")),
      mul("max_damage", max(0, sub("duration", "max_duration"))),
    ),
    span: "duration",
    note: "全程站在毒区，先线性升到最高每秒伤害，再按上限持续。",
  },
  viper_poison_attack: {
    value: mul("damage", "duration", min(B.hits, "max_stacks")),
    span: add("duration", mul(B.attackTime, sub(min(B.hits, "max_stacks"), 1))),
    note: "连续 3 次攻击，每层独立计完整持续伤害，不延长已有层。",
  },
  viper_predator: {
    value: mul("damage", div(mul(100, B.targetMissingHp), B.targetMaxHp)),
    note: "目标已缺失 50% 生命，每个缺失百分点计一份额外伤害。",
  },
  visage_soul_assumption: {
    value: add(
      "soul_base_damage",
      mul(
        "soul_charge_damage",
        min("stack_limit", floor(div(B.spell, "damage_limit"))),
      ),
    ),
    note: "附近发生 300 点英雄伤害，按每层所需伤害及层数上限折算。",
  },
  void_spirit_astral_step: {
    value: { physical: B.attack, magical: "pop_damage" },
    span: "pop_damage_delay",
    note: "沿途普攻一次，印记在减速结束时引爆。",
  },
  warlock_eldritch_summoning: {
    value: "imp_explode",
    note: "每 5 秒一名受影响的小兵阵亡，只计一个魔童的爆炸。",
  },
  warlock_upheaval: {
    value: rising(
      "damage_per_second",
      "max_damage",
      "AbilityChannelTime",
      "damage_tick_interval",
    ),
    span: "AbilityChannelTime",
    note: "全程施法，伤害每个间隔提高一档，达到上限后按上限计。",
  },
  weaver_geminate_attack: {
    value: mul(add(B.attack, "bonus_damage"), "extra_attack"),
    note: "只计追加的攻击，每发带有额外伤害。",
  },
  winter_wyvern_arctic_burn: {
    value: {
      byHealth: (taken) =>
        drain(0, "percent_damage", "damage_duration", "tick_rate", taken),
    },
    span: "damage_duration",
    note: "一次烧灼逐跳扣减当前生命，同一英雄不重复结算。",
  },
  witch_doctor_maledict: {
    value: {
      byHealth: (taken) =>
        curse(
          "AbilityDamage",
          "AbilityDuration",
          "ticks",
          "bonus_damage",
          taken,
        ),
    },
    span: "AbilityDuration",
    note: "诅咒后立即额外受到一次 300 点伤害。各轮爆发按累计失血更新，总量扣除外部伤害。",
  },
  zuus_static_field: {
    value: pct(B.targetHp, "damage_health_pct"),
    note: "一次普攻触发静电场，按命中前 1,000 当前生命计算。",
  },
  beastmaster_summon_thunderhide: {
    value: {
      physical: mul("thunderhide_total_damage_tooltip", B.hits),
      magical: unit("big_thunder_lizard_slam", "AbilityDamage"),
    },
    span: B.window,
    note: "5 秒内雷肤兽普通攻击 3 次，猛击命中一次。",
  },
  bex_tendril: {
    value: mul("damage", floor(div("AbilityDuration", "attack_rate_tooltip"))),
    span: "AbilityDuration",
    note: "触须存活到期，每个完整攻击间隔命中同一目标一次。",
  },
  bristleback_hairball: {
    value: mul(
      "quill_stacks",
      other("bristleback_quill_spray", "quill_base_damage"),
    ),
    note: "目标原本没有刺针，按当前等级一次基础刺针结算。",
  },
  broodmother_sticky_snare: {
    value: mul("damage_per_second", "root_duration"),
    span: "root_duration",
    note: "触发一条网线，持续伤害覆盖完整缠绕时长。",
  },
  clinkz_burning_barrage: {
    value: mul(pct(B.attack, "damage_pct"), "wave_count"),
    span: "AbilityChannelTime",
    note: "每波箭矢命中同一目标一次，不附加其他攻击特效。",
  },
  dark_seer_normal_punch: {
    value: mul("max_damage", travelRatio("max_distance")),
    note: "近期移动 600，按最大有效距离线性折算附伤。",
  },
  dragon_knight_fireball: {
    value: mul("damage", add("duration", "linger_duration")),
    span: add("duration", "linger_duration"),
    note: "目标全程处于火区，离开后承受完整粘滞伤害。",
  },
  earth_spirit_petrify: {
    value: "damage",
    note: "残岩碎裂时命中一名附近敌人。",
  },
  enchantress_bunny_hop: {
    value: {
      physical: B.attack,
      pure: pct(
        min(B.travel, other("enchantress_impetus", "distance_cap")),
        other("enchantress_impetus", "distance_damage_pct"),
      ),
    },
    note: "对 600 距离的一名目标发射一次带推进的攻击。",
  },
  furion_curse_of_the_forest: {
    value: mul(
      add("damage_per_second", "treant_damage_per_second"),
      "duration",
    ),
    span: "duration",
    note: "本体和一名树人各施加一层独立的完整诅咒。",
  },
  gyrocopter_side_gunner_spawn_ability: {
    value: B.attack,
    note: "机枪触发一次普通攻击，不使用物品特效。",
  },
  hoodwink_hunters_boomerang: {
    value: "damage",
    note: "一名敌人受到一次旋镖命中伤害。",
  },
  keeper_of_the_light_will_o_wisp: {
    value: mul("wisp_damage", "on_count"),
    span: "wisp_duration_tooltip",
    note: "幻火存活到期，每次闪亮命中同一名敌人一次。",
  },
  kunkka_tidal_wave: {
    value: "damage",
    note: "潮汐波经过目标时命中一次。",
  },
  lone_druid_spirit_bear_fetch: {
    value: "damage",
    span: "duration",
    note: "抓住一名敌人直至结束，面板已给出整段伤害。",
  },
  magnataur_horn_toss: {
    value: "damage",
    note: "一次抛掷击中一名英雄。",
  },
  medusa_cold_blooded: {
    value: other("medusa_mystic_snake", "snake_damage"),
    note: "受指向性技能触发一次单体秘术异蛇，计首跳基础伤害。",
  },
  meepo_fling_release: {
    value: "fling_damage",
    note: "魔晶解锁后先抓取再投掷，按一次落地伤害结算。",
  },
  muerta_spectral_slug: {
    value: "damage",
    note: "一发幽魂子弹命中一个目标。",
  },
  necrolyte_death_seeker: {
    value: other("necrolyte_death_pulse", "AbilityDamage"),
    note: "到达后对一名敌人结算同版死亡脉冲伤害。",
  },
  ogre_magi_smash: {
    value: mul("damage", min(B.hits, "attacks")),
    span: mul(min(B.hits, "attacks"), B.attackTime),
    note: "同一名敌方英雄连续攻击 3 次，按实际护盾层数反击。",
  },
  ogre_magi_unrefined_fireblast: {
    value: add("base_damage", mul(B.str, "str_multiplier")),
    note: "以 100 力量结算一次爆轰，忽略多重施法。",
  },
  oracle_rain_of_destiny: {
    value: mul("damage", "duration"),
    span: "duration",
    note: "一名敌人留在雨中，按每秒伤害乘持续时间。",
  },
  pangolier_rollup: {
    value: pct(B.attack, other("pangolier_gyroshell", "damage_pct")),
    note: "受击后滚过一名敌人，按同版地雷滚滚的攻击力比例计伤。",
  },
  phantom_assassin_fan_of_knives: {
    value: pct(B.targetMaxHp, "pct_health_damage_initial"),
    note: "按初始命中造成的目标最大生命值比例计。",
  },
  primal_beast_rock_throw: {
    value: add("base_damage", pct(B.str, "damage_str_pct")),
    note: "首块岩石命中，以 100 力量折算额外伤害，不重复计碎片。",
  },
  shadow_shaman_urnaconda: {
    value: "impact_damage",
    note: "计蛇罐落地冲击，后续守卫攻击归入增兵。",
  },
  shredder_flamethrower: {
    value: mul("damage_per_second", add("duration", "debuff_linger_duration")),
    span: add("duration", "debuff_linger_duration"),
    note: "全程面向同一英雄，计完整喷火和残留伤害。",
  },
  snapfire_spit_creep: {
    value: add(
      other("snapfire_mortimer_kisses", "damage_per_impact"),
      mul(
        other("snapfire_mortimer_kisses", "burn_damage"),
        add("burn_ground_duration", "burn_linger_duration"),
      ),
    ),
    span: add("burn_ground_duration", "burn_linger_duration"),
    note: "冲击和每秒烧灼取同版蜥蜴绝吻，持续时间取喷吐。",
  },
  sniper_concussive_grenade: {
    value: "damage",
    note: "手雷对同一名敌人造成一次爆炸伤害。",
  },
  techies_minefield_sign: {
    value: mul("scepter_move_damage", floor(div(B.travel, "scepter_move_amt"))),
    span: div(B.travel, B.speed),
    note: "敌人在雷区内移动 600 距离，按完整触发距离结算。",
  },
  terrorblade_terror_wave: {
    value: "damage",
    note: "能量波命中同一名敌人一次。",
  },
  tinker_warp_grenade: {
    value: "damage",
    note: "折跃光弹命中一名英雄一次。",
  },
  tiny_tree_channel: {
    value: mul(
      add(B.attack, other("tiny_toss_tree", "bonus_damage")),
      min(B.units, floor(div("AbilityChannelTime", "interval"))),
    ),
    span: "AbilityChannelTime",
    note: "附近 3 棵树，每棵命中同一英雄，计本体攻击力和扔树附伤。",
  },
  tusk_walrus_kick: {
    value: "damage",
    note: "只计被踢中的主目标一次伤害。",
  },
  undying_bite: {
    value: add(B.attack, "damage"),
    note: "咬中一名英雄，计一次普攻加额外物理伤害。",
  },
  viper_nose_dive: {
    value: mul(other("viper_corrosive_skin", "damage"), "effect_duration"),
    span: "effect_duration",
    note: "只计俯冲溅射的一层腐蚀皮肤，其他毒区伤害未计入。",
  },
  witch_doctor_voodoo_switcheroo: {
    value: mul(other("witch_doctor_death_ward", "damage"), B.hits),
    span: "duration",
    note: "变身期间按守卫击中同一目标 3 次估算，攻击力取同版死亡守卫。",
  },
  zuus_cloud: {
    value: mul(
      other("zuus_lightning_bolt", "damage"),
      floor(div("cloud_duration", "cloud_bolt_interval")),
    ),
    span: "cloud_duration",
    note: "雷云存活到期，每个间隔对同一英雄施放一次雷击。",
  },
  zuus_lightning_hands: {
    value: pct(
      other("zuus_arc_lightning", "arc_damage"),
      "arc_lightning_damage_pct",
    ),
    note: "开启状态下每次普攻只计一道弧形闪电的附伤。",
  },
};
export const earlierDamage: DamageRules = {
  crystal_maiden_freezing_field: {
    value: mul(
      "damage",
      min(B.hits, floor(div("AbilityChannelTime", "explosion_interval"))),
    ),
    span: "AbilityChannelTime",
    note: "随机落点按单个目标命中 3 次，受爆炸总数限制。",
  },
  kez_echo_slash: {
    value: mul(
      add("echo_hero_damage", pct(B.attack, "katana_echo_damage")),
      "katana_strikes",
    ),
    span: hitSpan("katana_strikes", "strike_interval"),
    note: "两次斩击均命中，计入旧版对英雄的额外伤害。",
  },
  venomancer_plague_ward: {
    value: mul("ward_damage_tooltip", floor(div("duration", B.attackTime))),
    span: "duration",
    note: "守卫存活到期，按基准每秒 1 次攻击，仅计守卫自身普攻。",
  },
  pugna_life_drain: {
    value: mul("health_drain", "AbilityChannelTime"),
    span: "AbilityChannelTime",
    note: "对敌方英雄持续汲取至引导结束。",
  },
  beastmaster_drums_of_slom: {
    value: "base_damage",
    note: "初始状态敲鼓一次。",
  },
  furion_curse_of_the_forest: {
    value: mul("damage_per_tree", B.units, "duration"),
    span: "duration",
    note: "按旧版主动诅咒计算，附近 3 棵树且目标全程受影响。",
  },
  juggernaut_swift_slash: {
    value: mul(
      add(B.attack, other("juggernaut_omni_slash", "bonus_damage")),
      ceil(
        mul(
          div("duration", B.attackTime),
          other("juggernaut_omni_slash", "attack_rate_multiplier"),
          haste(other("juggernaut_omni_slash", "bonus_attack_speed")),
        ),
      ),
    ),
    span: "duration",
    note: "按同版无敌斩的攻击加成和频率，时长取迅风斩。",
  },
  meepo_megameepo_fling: {
    value: "fling_damage",
    note: "超大米波有可投掷的分身，一次投掷命中。",
  },
  primal_beast_rock_throw: {
    value: "base_damage",
    note: "按旧版岩石首次命中的固定伤害计算。",
  },
};
