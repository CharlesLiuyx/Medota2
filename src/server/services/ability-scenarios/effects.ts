import { B } from "@/domain/ability-purpose/benchmark";
import type { RatingAxis } from "@/domain/ability-purpose/ratings";
import type { PurposeRole } from "@/domain/ability-purpose/taxonomy";
import {
  type Expr,
  atMost,
  over,
  atRankOf,
  unit,
  attribute,
  growth,
  orbLevel,
  reached,
  multi,
  abs,
  add,
  div,
  floor,
  max,
  min,
  mul,
  orb,
  other,
  pct,
  rank,
  sub,
  travelRatio,
} from "./formula";

type AxisValue = { axis: RatingAxis; value: Expr };
type EffectRule = AxisValue & {
  note: string;
  minLevel?: number;
  extra?: AxisValue;
  replaces?: RatingAxis;
};
export type EffectRole = Exclude<PurposeRole, "damage">;
export type EffectRules = Readonly<
  Partial<Record<EffectRole, Readonly<Record<string, EffectRule>>>>
>;

const warpDistance = mul(
  max(0, sub("AbilityCastRange", B.travel)),
  "warp_distance_factor",
);
const manaPercent = mul(100, div(B.targetMana, B.targetMaxMana));
const reachedManaThreshold = atMost(manaPercent, "mana_threshold");
const targetHealthPercent = mul(100, div(B.targetHp, B.targetMaxHp));
const lowHealthPercent = mul(100, div(B.emergencyHp, B.targetMaxHp));
const visible = over("visibility_threshold_pct", lowHealthPercent);
const berserk = min(
  1,
  div(mul(100, div(B.missingHp, B.maxHp)), sub(100, "hp_threshold_max")),
);
const corrosion = min("max_stacks", mul(B.hits, "stacks_per_attack"));
const uproar = mul(
  over(B.enemyAttack, "damage_limit"),
  min(B.hits, "stack_limit"),
);

// Observable scenario outcomes in the same units as the axes they extend.
export const effectRules: EffectRules = {
  disable: {
    dark_seer_normal_punch: {
      axis: "stun",
      value: mul("max_stun", travelRatio("max_distance")),
      extra: {
        axis: "push",
        value: mul("knockback_distance", travelRatio("max_distance")),
      },
      note: "近期移动 600，按与附加伤害相同的距离比例估算眩晕与击退。",
    },
    razor_plasma_field: {
      axis: "slow",
      value: add(
        "slow_min",
        mul(sub("slow_max", "slow_min"), travelRatio("radius")),
      ),
      note: "按与伤害相同的 600 距离线性估算减速，去程和回程只取一层。",
    },
    keeper_of_the_light_radiant_bind: {
      axis: "slow",
      value: min(100, mul(floor(div(B.travel, 100)), "slow")),
      extra: {
        axis: "magicLoss",
        value: atRankOf("keeper_of_the_light_spirit_form", "magic_resistance"),
      },
      note: "目标移动 600，每 100 距离叠一次减速。魔抗削减按同版灵魂形态的等级取值。",
    },
    tinker_warp_grenade: {
      axis: "push",
      value: warpDistance,
      extra: { axis: "slowTime", value: "debuff_duration" },
      note: "目标距离为 600。按剩余施法距离乘技能系数估算传送距离，随后减速。",
    },
    sniper_headshot: {
      axis: "slow",
      value: abs("slow"),
      note: "按一次触发的减速幅度和时长比较。缺少击退距离的换算系数，省略击退。",
    },
    tusk_walrus_kick: {
      axis: "push",
      value: "push_length",
      extra: { axis: "lock", value: "air_time" },
      note: "踢飞一名英雄，计飞踢距离、滞空时长和减速。落点附近的其他单位不计入。",
    },
    alchemist_corrosive_weaponry: {
      axis: "slow",
      value: mul("slow_per_stack", corrosion),
      note: "连续攻击 3 次，每次按技能层数叠加减速与基础攻击力削减，受层数上限限制。",
      extra: {
        axis: "attackLoss",
        value: mul("attack_dmg_per_stack", corrosion),
      },
    },
    antimage_persectur: {
      axis: "slow",
      value: mul(
        reachedManaThreshold,
        add(
          "move_slow_min",
          mul(
            sub("move_slow_max", "move_slow_min"),
            sub(1, div(manaPercent, "mana_threshold")),
          ),
        ),
      ),
      note: "目标还剩 50% 魔法。由触发阈值到空魔，在最低和最高减速间线性估算。",
    },
    bristleback_viscous_nasal_goo: {
      axis: "slow",
      value: add("base_move_slow", "move_slow_per_stack"),
      note: "对没有鼻液的目标施放一次，按基础值加第一层计算。",
      extra: { axis: "armorLoss", value: add("base_armor", "armor_per_stack") },
    },
    mirana_arrow: {
      axis: "stun",
      value: max(
        "arrow_min_stun",
        mul("arrow_max_stun", travelRatio("arrow_max_stunrange")),
      ),
      note: "与额外伤害使用相同的 600 飞行距离，按最远眩晕距离线性折算。",
    },
    primal_beast_uproar: {
      axis: "slow",
      value: mul("move_slow_per_stack", uproar),
      note: "受到 3 次各 150 点的英雄攻击后咆哮，按超过门槛的层数计算减速。",
    },
    viper_poison_attack: {
      axis: "slow",
      value: mul("movement_speed", min(B.hits, "max_stacks")),
      note: "与毒伤使用同一组 3 次命中，按最后一击后的有效层数计算减速和减魔抗。",
      extra: {
        axis: "magicLoss",
        value: mul("magic_resistance", min(B.hits, "max_stacks")),
      },
    },
    antimage_mana_break: {
      axis: "manaLoss",
      value: min(
        B.targetMana,
        add("mana_per_hit", pct(B.targetMaxMana, "mana_per_hit_pct")),
      ),
      note: "普攻一次，固定损魔加最大魔法值比例，上限为当前 500 点魔法。",
    },
    bane_ichor_of_nyctasha: {
      axis: "lock",
      value: pct(B.control, "status_resistance"),
      note: "一次击杀叠一层恐惧，按 2 秒负面状态新增的受限时间计。",
    },
    brewmaster_primal_split: {
      axis: "push",
      value: unit("brewmaster_fire_pull", "pull_distance"),
      note: "烈火战士成功牵引一次，按对应分裂等级的牵引距离。",
    },
    disruptor_glimpse: {
      axis: "push",
      value: min(B.travel, mul(B.speed, "backtrack_time")),
      note: "沿直线以 350 移速走出 600 距离，按回溯时间能覆盖的路程结算。",
    },
    dragon_knight_elder_dragon_form: {
      axis: "slow",
      value: rank("frost_bonus_movement_speed"),
      note: "冰龙形态的一次冰霜攻击，按实际变身等级读取减速。",
      minLevel: 3,
    },
    drow_ranger_multishot: {
      axis: "slow",
      value: abs(
        other("drow_ranger_frost_arrows", "frost_arrows_movement_speed"),
      ),
      note: "按同版同等级的霜冻之箭减速，后续箭只刷新。",
    },
    invoker_deafening_blast: {
      axis: "lock",
      value: orb("disarm_duration"),
      note: "雷元素决定缴械时长，冰元素决定击退时长。",
    },
    invoker_emp: {
      axis: "manaLoss",
      value: min(B.targetMana, orb("mana_burned")),
      note: "按雷元素等级损毁魔法，以 500 当前魔法为上限。",
    },
    invoker_forge_spirit: {
      axis: "armorLoss",
      value: mul(orb("armor_per_attack"), B.hits),
      note: "一只熔炉精灵连续命中 3 次，累加每击减甲。",
    },
    invoker_ghost_walk: {
      axis: "slow",
      value: abs(orb("enemy_slow")),
      note: "只取冰元素对附近敌人的减速幅度。",
    },
    invoker_tornado: {
      axis: "lock",
      value: orb("lift_duration"),
      note: "按冰元素等级计单个英雄的滞空时间。",
    },
    kunkka_x_marks_the_spot: {
      axis: "push",
      value: min(B.travel, mul(B.speed, "duration")),
      note: "敌人在送回前直行最多 600 距离，按敌方标记时长限制。",
    },
    lycan_summon_wolves: {
      axis: "attackSlow",
      value: unit("lycan_summon_wolves_critical_strike", "maim_attack_speed"),
      note: "4 级狼触发一次致残，取召唤单位的攻击速度削减。",
      minLevel: 4,
    },
    naga_siren_reel_in: {
      axis: "push",
      value: min(
        sub(B.travel, "min_pull_distance"),
        mul("AbilityChannelTime", "pull_strength"),
      ),
      note: "从 600 距离拉回，停在最小距离处，受引导时长限制。",
    },
    nyx_assassin_jolt: {
      axis: "manaLoss",
      value: min(
        B.targetMana,
        pct(pct(B.targetMaxMana, "max_mana_as_damage_pct"), "mana_burn_pct"),
      ),
      note: "以神智爆裂的减免前伤害为损魔基数估算，最多损毁 500。",
    },
    rattletrap_battery_assault: {
      axis: "stun",
      value: mul(B.miniStun, floor(div("duration", "interval"))),
      note: "范围内仅一名目标，未标时长的短暂眩晕按每次 0.1 秒估算。",
    },
    silencer_brain_drain: {
      axis: "manaLoss",
      value: mul(
        "permanent_int_steal_amount",
        attribute("manaPerIntelligence"),
      ),
      note: "一次非沉默击杀，按每点被窃取的智力减少 12 点魔法上限计。",
    },
    sniper_assassinate: {
      axis: "stun",
      value: B.miniStun,
      note: "计一次打断，未标时长的短暂眩晕按 0.1 秒估算。",
    },
    spectre_spectral_dagger: {
      axis: "slow",
      value: "bonus_movespeed",
      note: "匕首命中后，敌方减速取路径共用的移速变化幅度。",
    },
    spirit_breaker_nether_strike: {
      axis: "push",
      value: mul(
        other("spirit_breaker_greater_bash", "knockback_distance"),
        other("spirit_breaker_greater_bash", "bonus_knockback_multiplier"),
      ),
      note: "以同版巨力重击的击退距离乘幽冥一击倍率。",
    },
    undying_tombstone: {
      axis: "slow",
      value: abs(unit("undying_tombstone_zombie_deathstrike", "slow")),
      note: "一个墓碑僵尸对目标施加一层死亡渴望减速。",
    },
    vengefulspirit_nether_swap: {
      axis: "push",
      value: min(B.travel, "AbilityCastRange"),
      note: "与相距最多 600 的敌人换位，受施法距离限制。",
    },
    vengefulspirit_retribution: {
      axis: "amplify",
      value: "bonus_damage",
      note: "被击杀后只计对凶手的专属增伤比例。",
    },
    venomancer_plague_ward: {
      axis: "slow",
      value: pct(
        other("venomancer_poison_sting", "movement_speed"),
        "poison_sting_potency",
      ),
      note: "取同版毒刺减速乘守卫施毒系数，计一层。",
    },
    beastmaster_summon_thunderhide: {
      axis: "slowTime",
      value: "thunderhide_slam_duration",
      note: "按雷肤兽猛击一次的减速时长比较。",
    },
    bristleback_hairball: {
      axis: "armorLoss",
      value: add(
        other("bristleback_viscous_nasal_goo", "base_armor"),
        mul(
          "goo_stacks",
          other("bristleback_viscous_nasal_goo", "armor_per_stack"),
        ),
      ),
      note: "按基础减甲加上毛团施加的鼻液层数折算。",
    },
    crystal_maiden_crystal_clone: {
      axis: "root",
      value: other("crystal_maiden_frostbite", "duration"),
      note: "克隆破裂命中一名英雄，取同版冰封禁制时长。",
    },
    disruptor_kinetic_fence: {
      axis: "blockTime",
      value: "duration",
      note: "成功构造后按完整封路时长计。",
    },
    drow_ranger_glacier: {
      axis: "push",
      value: "knockback_distance",
      note: "冰川生成时将一名敌人击退一次。",
    },
    earth_spirit_petrify: {
      axis: "lock",
      value: "duration",
      note: "对敌方英雄施放，按化为残岩的时间计。",
    },
    enchantress_little_friends: {
      axis: "root",
      value: min(
        "max_root",
        add("root_base_duration", mul(B.units, "root_per_target")),
      ),
      note: "附近有 3 个参与攻击的单位，按缠绕上限截断。",
    },
    keeper_of_the_light_will_o_wisp: {
      axis: "lock",
      value: mul("on_duration", "on_count"),
      note: "合计所有闪亮阶段的强制行动时间，扣除闪灭间隔。",
    },
    kunkka_tidal_wave: {
      axis: "push",
      value: "knockback_distance",
      note: "目标被波浪完整拖拽一次。",
    },
    leshrac_greater_lightning_storm: {
      axis: "lock",
      value: "duration",
      note: "目标位于光环内，完整承受缴械。",
    },
    lone_druid_spirit_bear_fetch: {
      axis: "root",
      value: "duration",
      note: "敌人在整个拖拽期间被缠绕。",
    },
    medusa_cold_blooded: {
      axis: "lock",
      value: "stone_form_scepter_base_tooltip",
      note: "单体反击，计基础石化时长。",
    },
    oracle_rain_of_destiny: {
      axis: "weakenTime",
      value: "duration",
      note: "目标全程留在区域内，取治疗被削弱的时间。",
    },
    pangolier_rollup: {
      axis: "stun",
      value: atRankOf("pangolier_gyroshell", "stun_duration"),
      note: "触发一次滚动，以地雷滚滚的等级选本技能对应的眩晕时长。",
    },
    phantom_assassin_fan_of_knives: {
      axis: "weakenTime",
      value: "duration",
      note: "命中后禁用目标被动的时长。",
    },
    ringmaster_spotlight: {
      axis: "weakenTime",
      value: add("duration", "linger_duration"),
      note: "假设持续处在光束内，计攻击丢失减益及离开后的粘滞。",
    },
    tidehunter_dead_in_the_water: {
      axis: "lock",
      value: min("duration", mul(B.attackTime, "attacks_to_destroy")),
      note: "一名英雄每秒打锚一次，按锚被摧毁或束缚到期中较早者计。",
    },
    undying_bite: {
      axis: "silence",
      value: "zombie_duration",
      note: "咬中英雄，在变成僵尸期间始终沉默。",
    },
    viper_nose_dive: {
      axis: "attackSlow",
      value: other("viper_corrosive_skin", "bonus_attack_speed"),
      note: "按同版腐蚀皮肤的攻击速度降低量计。",
    },
    windrunner_gale_force: {
      axis: "push",
      value: mul("duration", "wind_strength"),
      note: "目标始终留在风区，以每秒推动速度乘持续时间。",
    },
  },
  protect: {
    queenofpain_succubus: {
      axis: "leech",
      value: add(
        "spell_lifesteal",
        mul(
          sub("spell_lifesteal_close", "spell_lifesteal"),
          min(
            1,
            max(
              0,
              div(
                sub("max_radius", B.travel),
                sub("max_radius", "close_radius"),
              ),
            ),
          ),
        ),
      ),
      note: "敌人距离为 600，在最近和最远距离的技能吸血比例之间线性插值。",
    },
    oracle_rain_of_destiny: {
      axis: "healAmp",
      value: "heal_amp",
      note: "一名友军站在雨中，同时获得每秒治疗和治疗增强。",
    },
    bloodseeker_sanguivore: {
      axis: "heal",
      value: min(
        B.missingHp,
        add("base_heal", pct(B.targetMaxHp, growth("heal_hp_pct"))),
      ),
      note: "亲自击杀一名最大生命 2,000 的英雄，计基础治疗和随英雄等级成长的治疗。",
    },
    clinkz_death_pact: {
      axis: "heal",
      value: min(B.missingHp, "health_gain"),
      note: "吞噬一个合格单位，按生命上限的增量估算同时获得的治疗，受缺失生命限制。",
    },
    huskar_berserkers_blood: {
      axis: "resistance",
      value: mul("maximum_magic_resist", berserk),
      note: "自身半血，按损失生命到满额阈值的比例估算魔抗和力量带来的每秒回复。",
      extra: {
        axis: "regen",
        value: mul(pct(B.str, "maximum_health_regen"), berserk),
      },
    },
    primal_beast_uproar: {
      axis: "armor",
      value: mul("roared_bonus_armor", uproar),
      note: "受到 3 次各 150 点的英雄攻击后咆哮，按超过门槛的层数计算护甲。",
    },
    spirit_breaker_bulldoze: {
      axis: "cleanse",
      value: pct(B.control, "status_resistance"),
      note: "在威吓生效时受到可缩短的 2 秒限制，按状态抗性折算提前解除的时间。",
      replaces: "status",
    },
    brewmaster_primal_split: {
      axis: "saveTime",
      value: rank("duration"),
      note: "至少一名元素战士存活，按本体脱离战场到重生的时长。",
    },
    broodmother_spiders_milk: {
      axis: "heal",
      value: mul(
        pct(B.targetMaxHp, "kill_heal_heroes"),
        floor(div("kill_heal_duration", "tick_rate")),
      ),
      note: "击杀一名 2,000 最大生命的英雄，按完整治疗跳数计算一个受益者。",
    },
    chen_zealot: {
      axis: "heal",
      value: "health_min",
      note: "复活一名狂热者，按技能提供的最低生命值估算恢复量。",
    },
    dark_willow_pixie_dust: {
      axis: "healAmp",
      value: "hp_regen_amp",
      note: "按可被选中时的常驻生命恢复增幅比较。",
    },
    dawnbreaker_solar_guardian: {
      axis: "heal",
      value: mul(
        "base_heal",
        floor(
          div(add("AbilityChannelTime", "airtime_duration"), "pulse_interval"),
        ),
      ),
      note: "一名友军承受引导与滞空期间所有完整治疗脉冲。",
    },
    death_prophet_exorcism: {
      axis: "heal",
      value: pct(mul("average_damage", "spirits", B.hits), "heal_percent"),
      note: "每只恶灵命中 3 次，按同一输出场景的总伤害折算返回治疗。",
    },
    elder_titan_ancestral_spirit: {
      axis: "armor",
      value: pct(
        pct(B.speed, "move_pct_heroes"),
        other("elder_titan_momentum", "armor_from_movespeed"),
      ),
      note: "经过一名英雄，以新增移速和同版动量系数折算额外护甲。",
    },
    elder_titan_momentum: {
      axis: "armor",
      value: pct(sub(B.speed, B.baseSpeed), "armor_from_movespeed"),
      note: "移速 350 中有 50 为额外移速，以此折算护甲。",
    },
    faceless_void_distortion_field: {
      axis: "saveTime",
      value: sub(
        div(
          "slow_distance_max",
          sub(B.projectile, pct(B.projectile, "attack_projectile_slow")),
        ),
        div("slow_distance_max", B.projectile),
      ),
      note: "以速度 1,000 的攻击弹道穿过完整减速区，按延后到达的秒数计。",
    },
    faceless_void_time_walk: {
      axis: "heal",
      value: min(
        B.missingHp,
        mul(B.enemyAttack, floor(div("backtrack_duration", B.attackTime))),
      ),
      note: "回溯期间每秒承受 150 伤害，最多恢复自身缺失生命。",
    },
    hoodwink_mistwoods_wayfarer: {
      axis: "evasion",
      value: "redirect_chance",
      note: "附近有树可供转向，把单次攻击转移概率计作闪避率。",
    },
    huskar_life_break: {
      axis: "resistance",
      value: "immunity_resist",
      note: "取飞跃期间的魔法抗性加成。",
    },
    invoker_ghost_walk: {
      axis: "regen",
      value: orb("health_regen"),
      note: "按对应元素等级，取每秒额外生命恢复。",
    },
    invoker_quas: {
      axis: "regen",
      value: mul(B.orbs, rank("hp_regen_per_instance")),
      note: "三个冰元素同时生效，不计额外元素等级。",
    },
    kez_ravens_veil: {
      axis: "cleanse",
      value: mul(B.control, "basic_dispel"),
      note: "弱驱散移除一项还剩 2 秒的可驱散减速。",
    },
    kunkka_admirals_rum: {
      axis: "saveTime",
      value: "buff_duration",
      note: "生命越过临界值，按朗姆酒延缓承受伤害的保护时长计。",
    },
    kunkka_ghostship: {
      axis: "saveTime",
      value: other("kunkka_admirals_rum", "buff_duration"),
      note: "友军被幽灵船碰到，双倍效果只影响延后比例，时长沿用朗姆酒。",
    },
    mars_arena_of_blood: {
      axis: "saveTime",
      value: "duration",
      note: "以竞技场完整阻挡外部攻击的时长计。",
    },
    mars_dauntless: {
      axis: "regen",
      value: pct(B.regen, "health_regen_per_enemy"),
      note: "敌方比友方多 1 名英雄，按每秒基础恢复 10 点折算增量。",
    },
    medusa_mana_shield: {
      axis: "shield",
      value: mul(B.mana, "damage_per_mana"),
      note: "将 750 当前魔法全部用于魔法盾，按每点魔法吸收量计算容量。",
    },
    meepo_geomancy: {
      axis: "regen",
      value: "tree_regen",
      note: "附近有树，按一个米波提供一层生命恢复。",
    },
    meepo_ransack: {
      axis: "heal",
      value: "health_steal_heroes",
      note: "攻击一名英雄，一名其他米波获得等量治疗。",
    },
    morphling_ebb_and_flow: {
      axis: "slowResistance",
      value: pct(B.str, "slow_resist_per_str"),
      note: "以 100 力量折算减速抗性。",
    },
    morphling_waveform: {
      axis: "saveTime",
      value: div(min(B.travel, "AbilityCastRange"), "speed"),
      note: "在技能允许的距离内前进 600，以飞行时间计无敌时长。",
    },
    omniknight_hammer_of_purity: {
      axis: "heal",
      value: pct(add("bonus_damage", pct(B.attack, "base_damage")), "heal_pct"),
      note: "按纯洁之锤本身的额外伤害计算完整回复。",
    },
    oracle_fortunes_end: {
      axis: "cleanse",
      value: B.control,
      note: "对友军驱散一次剩余 2 秒的可驱散减速。",
    },
    pangolier_fortune_favors_the_bold: {
      axis: "block",
      value: pct(pct(B.enemyAttack, B.procChance), abs("chance_reduce")),
      note: "假设一次攻击有 20% 几率造成额外 150 伤害，以触发率下降减少的期望伤害计。",
    },
    phantom_assassin_blur: {
      axis: "block",
      value: B.enemyAttack,
      note: "在一发 150 点攻击弹道飞行时开启，成功躲避该次攻击。",
    },
    phantom_lancer_doppelwalk: {
      axis: "saveTime",
      value: "delay",
      note: "按消失到重新出现之间的时间计。",
    },
    phoenix_supernova: {
      axis: "heal",
      value: B.missingHp,
      note: "恒星存活并满血重生，恢复基准缺失的 1,000 生命。",
    },
    pudge_dismember: {
      axis: "heal",
      value: min(
        B.missingHp,
        mul(
          add("dismember_damage", mul(B.str, "strength_damage")),
          "AbilityChannelTime",
        ),
      ),
      note: "按完整肢解的伤害等量治疗，以自身缺失生命为上限。",
    },
    pudge_innate_graft_flesh: {
      axis: "health",
      value: mul(
        "flesh_heap_strength_buff_amount",
        attribute("healthPerStrength"),
      ),
      note: "一次有效击杀增加一层力量，按本版每点力量的生命加成换算。",
    },
    rattletrap_armor_power: {
      axis: "armor",
      value: "armor_per_chainmail",
      note: "按消耗一件锁子甲获得的永久护甲计。",
    },
    silencer_brain_drain: {
      axis: "reduction",
      value: "damage_pct",
      note: "敌人已被沉默，取来自该敌人的伤害减免。",
    },
    skeleton_king_bone_guard: {
      axis: "revival",
      value: "reincarnate_time",
      note: "一名骷髅兵首次阵亡后复活所需时间，越短越好。",
    },
    skeleton_king_reincarnation: {
      axis: "revival",
      value: "reincarnate_time",
      note: "被动可用时从阵亡到复活的时间，越短越好。",
    },
    slark_dark_pact: {
      axis: "cleanse",
      value: max(0, sub(B.control, "delay")),
      note: "施法时减速还剩 2 秒，扣除延迟，计首轮强驱散提前解除的时间。",
    },
    terrorblade_sunder: {
      axis: "heal",
      value: max(
        0,
        sub(
          max(
            pct(B.maxHp, "hit_point_minimum_pct"),
            mul(B.maxHp, div(B.targetHp, B.targetMaxHp)),
          ),
          B.emergencyHp,
        ),
      ),
      note: "低血救援时自身剩 20% 生命，与半血目标交换，计净恢复。",
    },
    tidehunter_leviathans_catch: {
      axis: "health",
      value: "fish_health_bonus",
      note: "吃一条鱼增加的永久生命上限。",
    },
    tiny_insurmountable: {
      axis: "status",
      value: pct(B.str, "str_to_status_resist_pct"),
      note: "用 100 力量折算状态抗性。",
    },
    troll_warlord_switch_stance: {
      axis: "armor",
      value: mul(
        floor(div(B.agi, "attack_speed_interval")),
        "armor_per_interval",
      ),
      note: "近战姿态，以 100 敏捷提供的攻击速度加成计算完整护甲档数。",
    },
    undying_ceaseless_dirge: {
      axis: "revival",
      value: "respawn_delay",
      note: "技能就绪时按本版复活延迟计，越短越好。",
    },
    undying_soul_rip: {
      axis: "heal",
      value: mul("damage_per_unit", min(B.units, "max_units")),
      note: "附近有 3 个可供抽取的单位，为一名友方英雄治疗。",
    },
    void_spirit_intrinsic_edge: {
      axis: "regen",
      value: pct(
        mul(B.str, attribute("regenPerStrength")),
        "secondary_stat_bonus_pct",
      ),
      note: "按 100 力量提供的基础回复，取额外增加的每秒生命恢复。",
    },
    weaver_time_lapse: {
      axis: "heal",
      value: min(B.missingHp, mul(B.window, B.enemyAttack)),
      note: "回到 5 秒前，每秒受到一次 150 点攻击，计净恢复。",
    },
    wisp_tether: {
      axis: "regen",
      value: pct(B.regen, "tether_heal_amp"),
      note: "每秒回复 10 点生命，按连接传递比例计算友军收益。",
    },
    centaur_mount: {
      axis: "saveTime",
      value: "duration",
      note: "搭乘的友军全程留在便车中，按无敌持续时间计。",
    },
    crystal_maiden_crystal_clone: {
      axis: "block",
      value: B.enemyAttack,
      note: "滑行时躲避一发 150 伤害的普攻弹道。",
    },
    enchantress_bunny_hop: {
      axis: "block",
      value: B.enemyAttack,
      note: "后跳躲开一次 150 点攻击弹道。",
    },
    leshrac_greater_lightning_storm: {
      axis: "cleanse",
      value: min(B.control, "duration"),
      note: "弱驱散移除仍剩 2 秒的可驱散减速。",
    },
    lone_druid_spirit_bear_summon_druid: {
      axis: "heal",
      value: pct(B.maxHp, "summon_health_pct"),
      note: "熊灵存活并召回独行德鲁伊，按从致死状态恢复的生命计。",
    },
    meepo_fling_release: {
      axis: "block",
      value: div(B.spell, 2),
      note: "抓起另一名米波，假设 300 点伤害均摊，计携带者少承受的部分。",
    },
    muerta_spectral_slug: {
      axis: "saveTime",
      value: "duration",
      note: "仅计被击中目标获得的物理免疫时间，受益者为敌方。",
    },
    necrolyte_death_seeker: {
      axis: "heal",
      value: other("necrolyte_death_pulse", "heal"),
      note: "到达后为一名友军施加同版死亡脉冲治疗。",
    },
    nyx_assassin_burrow: {
      axis: "reduction",
      value: "damage_reduction",
      note: "已钻入地下，计受到的全伤害减免。",
    },
    ogre_magi_smash: {
      axis: "shield",
      value: mul(
        pct(B.enemyAttack, "damage_absorb_pct"),
        min(B.hits, "attacks"),
      ),
      note: "每次来袭攻击为 150，至多 3 次，按护盾剩余次数累计吸收量。",
    },
    oracle_diviners_deck: {
      axis: "shield",
      value: "barrier_amount",
      note: "本次抽中高塔，按一轮护盾吸收量计。",
    },
    pangolier_rollup: {
      axis: "resistance",
      value: "magic_resistance",
      note: "卷起期间生效的魔法抗性。",
    },
    shadow_demon_demonic_cleanse: {
      axis: "heal",
      value: "purge_damage",
      note: "按净愈结束时对友军的单次治疗量计。",
    },
    spirit_breaker_planar_pocket: {
      axis: "resistance",
      value: "magic_resistance",
      note: "保护目标期间只计裂魂人自身增加的魔法抗性。",
    },
    techies_minefield_sign: {
      axis: "saveTime",
      value: "minefield_duration",
      note: "在标识被立即触发的情况下，按地雷到标识销毁前的无敌时间计。",
    },
    terrorblade_demon_zeal: {
      axis: "regen",
      value: "hp_regen",
      note: "魔化代价单列，取增益期间本体每秒生命回复。",
    },
    undying_bite: {
      axis: "heal",
      value: min(B.missingHp, add(B.attack, "damage")),
      note: "咬中一名英雄，按伤害量恢复自身缺失的生命。",
    },
    weaver_time_lapse_ally: {
      axis: "heal",
      value: min(B.targetMissingHp, mul(B.window, B.enemyAttack)),
      note: "友军 5 秒内每秒受到 150 伤害，回溯不超过缺失生命。",
    },
  },
  mobility: {
    bloodseeker_thirst: {
      axis: "speedPct",
      value: mul(
        "bonus_movement_speed",
        max(
          0,
          min(
            1,
            div(
              sub("min_bonus_pct", targetHealthPercent),
              sub("min_bonus_pct", "max_bonus_pct"),
            ),
          ),
        ),
      ),
      note: "一名敌人剩余 50% 生命，按移速加成的起止阈值线性折算。",
    },
    juggernaut_bladeform: {
      axis: "speedPct",
      value: mul(
        "movement_speed_pct_per_stack",
        min("max_stacks", floor(div(B.window, "stack_gain_time"))),
      ),
      note: "与敏捷加成相同，按 5 秒未受伤时获得的完整层数计算移速。",
    },
    lina_fiery_soul: {
      axis: "speedPct",
      value: mul(
        "fiery_soul_move_speed_bonus",
        min(B.hits, "fiery_soul_max_stacks"),
      ),
      note: "技能在持续时间内命中 3 次，按有效叠层计算移速加成。",
    },
    ringmaster_the_box: {
      axis: "traversal",
      value: "invis_duration",
      note: "箱子持续期间可以相位移动。即使一级没有移速加成，仍可比较通行时长。",
    },
    centaur_horsepower: {
      axis: "speed",
      value: pct(B.str, "strength_to_movement_pct"),
      note: "100 力量且未装备鞋，折算常驻移速加成。",
    },
    chen_holy_persuasion: {
      axis: "warp",
      value: "teleport_delay",
      note: "对自身施放并顺利召回单位，延迟越短越好。",
    },
    dawnbreaker_converge: {
      axis: "distance",
      value: div(
        min(B.travel, other("dawnbreaker_celestial_hammer", "range")),
        2,
      ),
      note: "战锤飞出 600 距离后会合，英雄移动到中点。",
    },
    dawnbreaker_solar_guardian: {
      axis: "warp",
      value: add("AbilityChannelTime", "airtime_duration"),
      note: "按开始施法到落地的总准备时间，越短越好。",
    },
    death_prophet_witchcraft: {
      axis: "speedPct",
      value: growth("movement_speed_pct"),
      note: "只计英雄升至 15 级获得的累计移速成长。",
    },
    elder_titan_ancestral_spirit: {
      axis: "speedPct",
      value: min("move_pct_cap", "move_pct_heroes"),
      note: "游魂经过一名英雄后返回，取新增的移速比例。",
    },
    ember_spirit_fire_remnant: {
      axis: "travelSpeed",
      value: pct(B.speed, "speed_multiplier"),
      note: "以 350 移速计算残焰向落点移动的速度。",
    },
    ember_spirit_sleight_of_fist: {
      axis: "distance",
      value: min(B.travel, "AbilityCastRange"),
      note: "攻击距起点最多 600 的单个英雄，只计离开起点的距离。",
    },
    invoker_wex: {
      axis: "speedPct",
      value: mul(B.orbs, rank("move_speed_per_instance")),
      note: "三个雷元素同时生效，取所选基础等级的移速加成。",
    },
    keeper_of_the_light_bright_speed: {
      axis: "speed",
      value: floor(div(B.int, "intelligence_per_speed")),
      note: "100 智力，按完整智力档数折算移速。",
    },
    kunkka_x_marks_the_spot: {
      axis: "distance",
      value: min(B.travel, mul(B.speed, "allied_duration")),
      note: "友军在标记期间直行最多 600 距离后返回。",
    },
    lone_druid_spirit_link: {
      axis: "speed",
      value: "bonus_movement_speed_druid",
      note: "熊灵存活，仅计独行德鲁伊本体获得的移速。",
    },
    marci_special_delivery: {
      axis: "distance",
      value: B.travel,
      note: "信使距玛西 600，传送一次，只计送达距离。",
    },
    monkey_king_transfiguration: {
      axis: "distance",
      value: min(
        B.travel,
        other("monkey_king_wukongs_command", "second_radius"),
      ),
      note: "在阵中替换距离最多 600 的猴子猴孙，限制在第二圈内。",
    },
    muerta_pierce_the_veil: {
      axis: "traversal",
      value: "duration",
      note: "只计变身期间相位移动的持续时间。",
    },
    night_stalker_darkness: {
      axis: "traversal",
      value: "duration",
      note: "取遮日后自由飞行的持续时间。",
    },
    puck_ethereal_jaunt: {
      axis: "distance",
      value: min(B.travel, other("puck_illusory_orb", "max_distance")),
      note: "法球飞出 600 距离后传送，受法球最大距离限制。",
    },
    pudge_meat_hook: {
      axis: "distance",
      value: min(B.travel, "AbilityCastRange"),
      note: "友军在 600 距离被勾至身边，受肉钩射程限制。",
    },
    razor_unstable_current: {
      axis: "speedPct",
      value: growth("movespeed_pct"),
      note: "只计升至 15 级时逐级获得的移速加成。",
    },
    weaver_time_lapse: {
      axis: "distance",
      value: min(B.travel, mul(B.speed, B.window)),
      note: "直行 600 距离后回到 5 秒前的位置。",
    },
    winter_wyvern_arctic_burn: {
      axis: "traversal",
      value: "duration",
      note: "取高飞期间无视地形的持续时间。",
    },
    bounty_hunter_wind_walk_ally: {
      axis: "speedPct",
      value: other("bounty_hunter_wind_walk", "bonus_move_speed_pct"),
      note: "继承当前等级暗影步的移速加成。",
    },
    centaur_mount: {
      axis: "distance",
      value: min(B.travel, mul(B.speed, "duration")),
      note: "便车运送一名友军最多 600 距离。",
    },
    centaur_work_horse: {
      axis: "hasteTime",
      value: "duration",
      note: "按套上便车后获得冲撞加速的持续时间计。",
    },
    dazzle_through_the_realm: {
      axis: "distance",
      value: B.travel,
      note: "灵魂与本体相距 600，成功穿越并会合。",
    },
    drow_ranger_glacier: {
      axis: "traversal",
      value: "shard_duration",
      note: "卓尔游侠在冰川存在期间可穿行坡面。",
    },
    faceless_void_time_walk_reverse: {
      axis: "distance",
      value: min(B.travel, other("faceless_void_time_walk", "range")),
      note: "先向前漫游 600 距离，再原路返回。",
    },
    lina_flame_cloak: {
      axis: "traversal",
      value: "flame_cloak_duration",
      note: "按斗篷提供无阻碍移动的时间比较。",
    },
    lone_druid_spirit_bear_fetch: {
      axis: "distance",
      value: min(B.travel, mul(B.speed, "duration")),
      note: "熊灵以基准移速拖动友军，路程上限取 600。",
    },
    necrolyte_death_seeker: {
      axis: "distance",
      value: min(B.travel, "AbilityCastRange"),
      note: "飞向 600 距离的单位，受最大施法距离限制。",
    },
    snapfire_gobble_up: {
      axis: "distance",
      value: min(B.travel, other("snapfire_spit_creep", "AbilityCastRange")),
      note: "吞下并吐出友军，按喷吐射程内的 600 距离计。",
    },
    snapfire_spit_creep: {
      axis: "distance",
      value: min(B.travel, "AbilityCastRange"),
      note: "将被吞入的友军朝 600 距离的落点吐出。",
    },
    sniper_concussive_grenade: {
      axis: "distance",
      value: mul("knockback_distance", "self_push"),
      note: "狙击手自身也被手雷击退一次。",
    },
    templar_assassin_trap_teleport: {
      axis: "warp",
      value: "AbilityChannelTime",
      note: "已有目标陷阱，计传送所需引导时间。",
    },
    viper_nose_dive: {
      axis: "travelSpeed",
      value: "dive_speed",
      note: "按技能给出的俯冲速度比较。",
    },
    weaver_time_lapse_ally: {
      axis: "distance",
      value: min(B.travel, mul(B.window, B.speed)),
      note: "友军在 5 秒内前进 600 距离，回溯到起点。",
    },
  },
  intel: {
    sniper_take_aim: {
      axis: "sightTime",
      value: "duration",
      note: "主动开启瞄准，按锥形视野加成生效的秒数计。",
    },
    bloodseeker_thirst: {
      axis: "observations",
      value: visible,
      extra: { axis: "sightTime", value: mul(B.window, visible) },
      note: "一名敌人在 5 秒内保持 20% 生命，满足显形阈值时，计一个目标及持续视野。",
    },
    dawnbreaker_break_of_dawn: {
      axis: "sightBonus",
      value: pct(B.vision, "max_vision_pct"),
      note: "按白天开始时 1,800 基础视野折算额外视野。",
    },
    disruptor_thunder_strike: {
      axis: "sightTime",
      value: mul(sub("strikes", 1), "strike_interval"),
      note: "按第一次到最后一次雷击之间的连续视野计。",
    },
    drow_ranger_wave_of_silence: {
      axis: "sightTime",
      value: mul("gust_reveals_invis", "silence_duration"),
      note: "命中一名隐身英雄，按沉默期间持续显形估算。",
    },
    hoodwink_bushwhack: {
      axis: "sightTime",
      value: "debuff_duration",
      note: "以一名敌人视野降为零的持续时间计。",
    },
    life_stealer_infest: {
      axis: "stealth",
      value: B.window,
      note: "在存活的宿主体内隐藏一个 5 秒观察期。",
    },
    lycan_summon_wolves: {
      axis: "stealth",
      value: sub(
        "wolf_duration",
        unit("lycan_summon_wolves_invisibility", "fade_delay"),
      ),
      note: "3 级起精灵狼不攻击，从存活时间扣去进入隐身前的等待。",
      minLevel: 3,
    },
    monkey_king_mischief: {
      axis: "stealth",
      value: B.window,
      note: "5 秒内不攻击、不用物品、未受伤，保持伪装。",
    },
    monkey_king_wukongs_command: {
      axis: "stealth",
      value: min(
        "duration",
        other("monkey_king_transfiguration", "transfiguration_duration"),
      ),
      note: "仅计阵中实际替换一个猴子猴孙的伪装时长。",
    },
    oracle_prognosticate: {
      axis: "observations",
      value: 2,
      note: "确认两项独立情报，下一枚神符的位置和肉山复活时间各计一次。",
    },
    shadow_shaman_fowl_play: {
      axis: "stealth",
      value: "hex_duration",
      note: "触发后以小鸡形态混入其他小鸡，按变身时长计。",
    },
    templar_assassin_meld: {
      axis: "stealth",
      value: B.window,
      note: "5 秒内保持静止且不攻击，按完整观察期计。",
    },
    treant_natures_guise: {
      axis: "stealth",
      value: B.window,
      note: "主动已就绪，持续靠树并且 5 秒内不攻击。",
    },
    bounty_hunter_wind_walk_ally: {
      axis: "stealth",
      value: other("bounty_hunter_wind_walk", "duration"),
      note: "继承暗影步的隐身时间。",
    },
    broodmother_sticky_snare: {
      axis: "sightTime",
      value: "root_duration",
      note: "网线触发后，缠绕期间在战争迷雾中显形。",
    },
    drow_ranger_glacier: {
      axis: "sightTime",
      value: "shard_duration",
      note: "站在山顶，在冰川持续期间获得飞行视野。",
    },
    hoodwink_decoy: {
      axis: "stealth",
      value: min("duration", B.window),
      note: "在幻象存活时隐蔽，观察 5 秒或至幻象到期。",
    },
    nyx_assassin_burrow: {
      axis: "stealth",
      value: B.window,
      note: "钻地保持 5 秒，期间不主动解除隐身。",
    },
    rattletrap_jetpack: {
      axis: "sightTime",
      value: "duration",
      note: "整个飞行阶段拥有飞行视野。",
    },
    ringmaster_spotlight: {
      axis: "sightTime",
      value: add("duration", "linger_duration"),
      note: "目标始终在光束下，显形持续至灯光结束后的粘滞消失。",
    },
    slark_depth_shroud: {
      axis: "stealth",
      value: "duration",
      note: "一名友军全程留在云雾内。",
    },
    treant_eyes_in_the_forest: {
      axis: "sight",
      value: "vision_aoe",
      note: "一棵树眼提供的顺畅视野半径。",
    },
    witch_doctor_voodoo_switcheroo: {
      axis: "stealth",
      value: "duration",
      note: "在整个变身期间隐藏本体。",
    },
  },
  forces: {
    invoker_forge_spirit: {
      axis: "unitAttack",
      value: orb("spirit_damage"),
      note: "按火元素等级读取单个熔炉精灵的攻击力。",
    },
    life_stealer_infest: {
      axis: "count",
      value: 1,
      note: "感染并支配一个敌方非英雄单位。",
    },
    beastmaster_summon_thunderhide: {
      axis: "unitAttack",
      value: "thunderhide_total_damage_tooltip",
      note: "按一只雷肤兽的面板攻击力计。",
    },
    shadow_shaman_urnaconda: {
      axis: "unitTime",
      value: "ward_duration",
      note: "一条巨蛇守卫存活至到期。",
    },
    undying_bite: {
      axis: "count",
      value: 1,
      note: "另一个可选场景中咬死一名非英雄单位，获得一个可控僵尸。",
    },
  },
  empower: {
    huskar_berserkers_blood: {
      axis: "attackSpeed",
      value: mul("maximum_attack_speed", berserk),
      note: "自身半血，按损失生命到满额阈值的比例估算攻速加成。",
    },
    invoker_alacrity: {
      axis: "attack",
      value: orb("bonus_damage"),
      note: "火和雷采用同一元素等级，比较攻击力与攻击速度加成。",
      extra: { axis: "attackSpeed", value: orb("bonus_attack_speed") },
    },
    lina_fiery_soul: {
      axis: "attackSpeed",
      value: mul(
        "fiery_soul_attack_speed_bonus",
        min(B.hits, "fiery_soul_max_stacks"),
      ),
      note: "技能在持续时间内命中 3 次，按有效叠层计算攻速加成。",
    },
    morphling_replicate: {
      axis: "granted",
      value: B.copiedAbilities,
      note: "目标有 3 个可复制的基础技能，按本次变形获得的技能数计。",
    },
    night_stalker_midnight_feast: {
      axis: "manaBudget",
      value: min(sub(B.maxMana, B.mana), pct(B.maxMana, "mp_restore")),
      note: "夜间吞噬普通单位，按 1,500 魔法上限折算回复量，受缺失魔法限制。",
      replaces: "manaPct",
    },
    primal_beast_uproar: {
      axis: "attack",
      value: mul("bonus_damage_per_stack", uproar),
      note: "受到 3 次各 150 点的英雄攻击后咆哮，按超过门槛的层数计算攻击力。",
    },
    rubick_spell_steal: {
      axis: "granted",
      value: 1,
      note: "成功窃取一个可用法术，不计神杖提供的额外栏位。",
    },
    wisp_overcharge: {
      axis: "spellAmp",
      value: "bonus_spell_amp",
      note: "此项是过载的技能增强，攻速和连接收益分别折算。",
    },
    arc_warden_runic_infusion: {
      axis: "statBonus",
      value: mul(
        B.attributes,
        "all_attribute_bonus_per_stack",
        "bonus_stacks_per_rune_pickup",
      ),
      note: "拾取一次强化神符，将力量、敏捷和智力增量相加。",
    },
    axe_culling_blade: {
      axis: "cooldownPct",
      value: 100,
      note: "成功淘汰一名英雄，刷新本技能全部冷却。",
    },
    axe_one_man_army: {
      axis: "statBonus",
      value: pct(B.armor, "armor_pct_as_strength"),
      note: "附近没有友军，以 15 点护甲折算力量加成。",
    },
    bristleback_prickly: {
      axis: "outgoing",
      value: "amp_pct",
      note: "攻击身后的敌方英雄，取 15 级时的伤害增强。",
    },
    dark_willow_pixie_dust: {
      axis: "manaPct",
      value: "mana_regen_amp",
      note: "按可被选中时的常驻魔法恢复提升计算。",
    },
    dawnbreaker_solar_guardian: {
      axis: "buffTime",
      value: "daytime_duration",
      note: "取技能为依赖白天的效果创造的有效时长。",
    },
    doom_bringer_devour: {
      axis: "granted",
      value: 1,
      note: "开启技能获取，吞噬一个携带一项可获取技能的单位。",
    },
    dragon_knight_wyrms_wrath: {
      axis: "areaBonus",
      value: "bonus_aoe",
      note: "按技能提供的固定作用范围加成比较。",
    },
    drow_ranger_marksmanship: {
      axis: "attack",
      value: pct("bonus_damage", "chance"),
      note: "附近无禁用目标，按触发概率计算每次攻击的额外攻击力。",
    },
    drow_ranger_trueshot: {
      axis: "statBonus",
      value: pct(B.agi, "trueshot_agi_bonus"),
      note: "以自身 100 敏捷计算本体光环加成，包括英雄等级成长。",
    },
    enchantress_rabblerouser: {
      axis: "outgoing",
      value: growth("damage_amp"),
      note: "受控单位攻击敌方英雄，仅计升至 15 级的累计增伤。",
    },
    furion_spirit_of_the_forest: {
      axis: "attackPct",
      value: mul(B.units, "damage_per_tree_pct"),
      note: "目标附近有 3 棵普通树，无树人。",
    },
    grimstroke_soul_chain: {
      axis: "extraEffects",
      value: 1,
      note: "两名英雄成功连接，一次指向法术额外影响另一名英雄。",
    },
    huskar_blood_magic: {
      axis: "manaBudget",
      value: B.castMana,
      note: "一件消耗 100 魔法的物品改用生命支付，计替代的耗魔量，生命代价另算。",
    },
    invoker_exort: {
      axis: "attack",
      value: mul(B.orbs, rank("bonus_damage_per_instance")),
      note: "三个火元素同时生效，计本体获得的总攻击力加成。",
    },
    invoker_ghost_walk: {
      axis: "mana",
      value: orb("mana_regen"),
      note: "按选定元素等级取每秒魔法回复。",
    },
    invoker_invoke: {
      axis: "cooldownPct",
      value: min(
        100,
        mul(
          100,
          div(
            mul(B.orbs, orbLevel(), "cooldown_reduction_per_orb"),
            "AbilityCooldown",
          ),
        ),
      ),
      note: "三种元素按相同等级学习，累计冷却缩减不超过基础冷却。",
    },
    invoker_quas: {
      axis: "statBonus",
      value: mul("strength_bonus", orbLevel()),
      note: "每级冰的被动力量加成累计至所选等级。",
    },
    invoker_wex: {
      axis: "attackSpeed",
      value: mul(B.orbs, rank("attack_speed_per_instance")),
      note: "三个雷元素同时生效，合计攻击速度加成。",
    },
    jakiro_double_trouble: {
      axis: "extraEffects",
      value: 1,
      note: "一次攻击指令产生两次攻击，计多出的一次判定。伤害折减已计入输出。",
    },
    juggernaut_bladeform: {
      axis: "statBonus",
      value: pct(
        B.agi,
        mul(
          "agi_bonus_pct_per_stack",
          min("max_stacks", floor(div(B.window, "stack_gain_time"))),
        ),
      ),
      note: "5 秒未受伤，按完整叠层数和 100 基础敏捷计算。",
    },
    keeper_of_the_light_chakra_magic: {
      axis: "manaBudget",
      value: "mana_restore",
      note: "为一名缺魔友军施放一次，取实际补充魔法值。",
    },
    kez_switch_weapons: {
      axis: "outgoing",
      value: "katana_swap_bonus_damage",
      note: "切换到长刀后的第一次有效攻击或技能。",
    },
    largo_amphibian_rhapsody: {
      axis: "granted",
      value: 3,
      note: "进入演奏状态，一次获得三首可选乐曲。",
    },
    largo_encore: {
      axis: "buffTime",
      value: pct(B.window, "buff_amplification"),
      note: "对友军施加一个 5 秒增益，取额外延长的时间。",
    },
    leshrac_defilement: {
      axis: "areaBonus",
      value: mul(B.int, "aoe_per_int"),
      note: "按 100 智力换算作用范围加成。",
    },
    lich_death_charge: {
      axis: "manaBudget",
      value: min(
        sub(B.maxMana, B.mana),
        pct(B.creepHp, "active_mana_restore_pct_of_health"),
      ),
      note: "牺牲一名当前生命 500 的友军单位，回复不超过已缺失的魔法。",
    },
    life_stealer_ghoul_frenzy: {
      axis: "attackSpeed",
      value: growth("attack_speed_bonus"),
      note: "只计英雄升至 15 级所得的累计攻速加成。",
    },
    lion_mana_drain: {
      axis: "manaBudget",
      value: min(B.targetMana, mul("duration", "mana_per_second")),
      note: "完整吸取同一敌人，最多吸取剩余的 500 魔法。",
    },
    luna_eclipse: {
      axis: "buffTime",
      value: "night_duration",
      note: "取为依赖夜晚的效果创造的有效时长。",
    },
    luna_lunar_blessing: {
      axis: "attack",
      value: growth("self_bonus_damage"),
      note: "按本体获得的攻击力成长，不再乘一次双倍系数。",
    },
    medusa_mystic_snake: {
      axis: "manaBudget",
      value: pct(B.targetMaxMana, "snake_mana_steal"),
      note: "异蛇命中一名最大魔法 1,000 的目标后返回。",
    },
    meepo_geomancy: {
      axis: "chargeGain",
      value: 1,
      note: "一名米波站在有效地形，给另一名米波贡献一层加成。",
    },
    morphling_ebb_and_flow: {
      axis: "range",
      value: pct(B.agi, "attack_range_per_agi"),
      note: "以 100 敏捷折算攻击距离加成。",
    },
    morphling_morph_agi: {
      axis: "statBonus",
      value: min(sub(B.str, 1), mul("morph_rate", B.window)),
      note: "持续转化 5 秒，只计增加的敏捷，至少留 1 点力量。",
    },
    morphling_morph_str: {
      axis: "statBonus",
      value: min(sub(B.agi, 1), mul("morph_rate", B.window)),
      note: "持续转化 5 秒，只计增加的力量，至少留 1 点敏捷。",
    },
    nevermore_necromastery: {
      axis: "attack",
      value: mul(
        "necromastery_damage_per_soul",
        min("souls_per_hero_kill", "necromastery_max_souls"),
      ),
      note: "从零灵魂起击杀一名英雄，计算新增攻击力。",
    },
    nyx_assassin_scarab_metabolism: {
      axis: "mana",
      value: pct(B.maxMana, "mana_regen_pct"),
      note: "满足脱离战斗条件，以 1,500 最大魔法计算每秒回复。",
    },
    obsidian_destroyer_objurgation: {
      axis: "manaBudget",
      value: "bonus_mana",
      note: "以被动提升的魔法上限计新增可用魔法。",
    },
    ogre_magi_dumb_luck: {
      axis: "manaBudget",
      value: mul(B.str, "mana_per_str"),
      note: "智力受限，按 100 力量计算新增魔法上限。",
    },
    ogre_magi_multicast: {
      axis: "extraEffects",
      value: div(
        add(
          multi("multicast_2_times"),
          multi("multicast_3_times"),
          multi("multicast_4_times"),
        ),
        100,
      ),
      note: "以 100 力量补足已解锁档位的概率，按至少二、三、四重的累积概率估算额外次数。",
    },
    omniknight_hammer_of_purity: {
      axis: "range",
      value: "attack_range_bonus",
      note: "仅比较强化攻击新增的攻击距离。",
    },
    phoenix_supernova: {
      axis: "cooldownPct",
      value: 100,
      note: "恒星成功重生，刷新一个处于冷却中的可刷新技能。",
    },
    primal_beast_colossal: {
      axis: "areaBonus",
      value: pct(
        B.radius,
        mul(floor(div(B.maxHp, "hp_per_threshold")), "aoe_per_threshold"),
      ),
      note: "以 2,000 最大生命、300 基准半径折算额外作用范围。",
    },
    puck_puckish: {
      axis: "manaBudget",
      value: pct(B.maxMana, "mana_and_health_restore_pct"),
      note: "躲开一次普攻，按自身 1,500 最大魔法计算回复。",
    },
    pugna_oblivion_savant: {
      axis: "spellAmp",
      value: "tower_scale",
      note: "摧毁一座防御塔，计一层技能增强。",
    },
    rattletrap_armor_power: {
      axis: "spellAmp",
      value: mul(B.armor, "damage_per_armor"),
      note: "取 15 护甲带来的输出增幅。",
    },
    razor_static_link: {
      axis: "attack",
      value: mul(min(B.window, "drain_length"), "drain_rate"),
      note: "连续连接 5 秒，按每秒吸取速率计算本体新增攻击力。",
    },
    silencer_brain_drain: {
      axis: "outgoing",
      value: "damage_pct",
      note: "对一名已被沉默的目标，取自身增伤比例。",
    },
    skeleton_king_bone_guard: {
      axis: "chargeGain",
      value: min("max_skeleton_charges", 2),
      note: "从零能量杀死一名英雄，按说明获得 2 点能量，受储量上限限制。",
    },
    skywrath_mage_shield_of_the_scion: {
      axis: "statBonus",
      value: "bonus_intelligence",
      note: "一次魔法技能伤害命中英雄，计一层智力。",
    },
    slark_essence_shift: {
      axis: "statBonus",
      value: mul(B.hits, "agi_gain"),
      note: "连续普攻同一英雄 3 次，计临时增加的敏捷。",
    },
    sniper_assassinate: {
      axis: "cooldownPct",
      value: min(
        100,
        mul(100, div("cooldown_reduction_on_kill", "AbilityCooldown")),
      ),
      note: "击杀一名英雄，取技能缩短的冷却占基础冷却的比例。",
    },
    storm_spirit_galvanized: {
      axis: "mana",
      value: mul(
        add(floor(div(B.heroLevel, "level_divisor")), 1),
        add("mp_per_kill", "perma_mp_per_kill"),
      ),
      note: "到 15 级额外完成一次击杀，未阵亡，合计现有能量和永久魔法回复。",
    },
    sven_wrath_of_god: {
      axis: "attack",
      value: mul(B.str, "bonus_damage_per_str"),
      note: "以 100 力量折算额外攻击力。",
    },
    techies_mutually_assured_destruction: {
      axis: "mana",
      value: pct(B.maxMana, "bonus_mana_as_mana_regen"),
      note: "按最大魔法值和英雄等级系数计算每秒魔法恢复。",
    },
    tidehunter_leviathans_catch: {
      axis: "range",
      value: "fish_attack_range",
      note: "吃一条鱼获得的永久攻击距离。",
    },
    tinker_eureka: {
      axis: "cooldownPct",
      value: min(
        "max_cdr",
        mul(floor(div(B.int, "int_per_one_cdr")), "one_percent_tooltip"),
      ),
      note: "100 智力，按完整档数计算物品冷却缩减并限制在技能上限内。",
    },
    tinker_rearm: {
      axis: "cooldownPct",
      value: 100,
      note: "成功引导后，刷新一个可刷新的技能。",
    },
    troll_warlord_switch_stance: {
      axis: "range",
      value: "bonus_range",
      note: "以近战为参照，切回远程获得的攻击距离。",
    },
    ursa_maul: {
      axis: "attack",
      value: pct(B.hp, "health_as_damage_pct"),
      note: "以 1,000 当前生命值折算攻击力加成。",
    },
    vengefulspirit_retribution: {
      axis: "outgoing",
      value: "bonus_damage",
      note: "上一次击杀自己的敌方英雄存活，按对其增伤比较。",
    },
    venomancer_noxious_plague: {
      axis: "extraEffects",
      value: min(B.units, "spread_count"),
      note: "一轮瘟疫结束，附近有 3 个可传播目标，取额外影响人数。",
    },
    visage_soul_assumption: {
      axis: "chargeGain",
      value: min("stack_limit", floor(div(B.spell, "damage_limit"))),
      note: "附近累计造成 300 伤害，按阈值和上限计算充能层数。",
    },
    void_spirit_intrinsic_edge: {
      axis: "attackSpeed",
      value: pct(B.agi, "secondary_stat_bonus_pct"),
      note: "按 100 敏捷提供的攻速折算额外加成。",
    },
    weaver_threads_of_fate: {
      axis: "attackPct",
      value: "damage_per_thread_hero",
      note: "和一名敌方英雄保持有效距离，成功建立一条线。",
    },
    winter_wyvern_eldwurms_edda: {
      axis: "statBonus",
      value: pct(B.int, "tooltip_int_pct"),
      note: "消耗时基础智力 100，计永久新增智力。",
    },
    wisp_tether: {
      axis: "mana",
      value: pct(B.manaRegen, "tether_mana_amp"),
      note: "自身每秒回复 5 点魔法，折算连接友军每秒所得。",
    },
    lycan_wolf_bite: {
      axis: "buffTime",
      value: other("lycan_shapeshift", "duration"),
      note: "友军获得同版变身，按完整变身时长计。",
    },
    nyx_assassin_burrow: {
      axis: "cooldownPct",
      value: "cooldown_reduction",
      note: "此项是钻地期间穿刺的冷却缩减，施法距离另计。",
    },
    oracle_diviners_deck: {
      axis: "spellAmp",
      value: "spell_amplification",
      note: "本次抽中死亡，取该牌提供的技能增强。",
    },
    rattletrap_overclocking: {
      axis: "buffTime",
      value: "buff_duration",
      note: "多项强化共用同一持续时间，结束后的代价另计。",
    },
    techies_minefield_sign: {
      axis: "outgoing",
      value: "bonus_mine_damage_pct",
      note: "只计标识范围内一颗地雷的额外伤害比例。",
    },
    terrorblade_terror_wave: {
      axis: "buffTime",
      value: "scepter_meta_duration",
      note: "按怵潮授予的魔化时长，取同版魔化的攻击参数。",
    },
    witch_doctor_voodoo_switcheroo: {
      axis: "buffTime",
      value: "duration",
      note: "按获得死亡守卫形态的有效时间计。",
    },
  },
  growth: {
    chen_holy_persuasion: {
      axis: "gold",
      value: pct(B.bountyGold, "gold_pct"),
      note: "劝化一名击杀奖励为 100 金的生物，将奖励比例换算为实际金钱。",
      replaces: "goldPct",
    },
    bane_ichor_of_nyctasha: {
      axis: "stackProgress",
      value: div(100, "max_terrors"),
      note: "对同一英雄首次叠加恐惧，按一次击杀占叠层上限的百分比计。",
    },
    invoker_invoke: {
      axis: "levelGain",
      value: add(
        reached("first_ability_level"),
        reached("second_ability_level"),
        reached("third_ability_level"),
      ),
      note: "逐一检查三个等级门槛，累计至英雄 15 级已获得的额外技能点。",
    },
    lich_death_charge: {
      axis: "xp",
      value: pct(B.bountyXp, "xp_pct"),
      note: "牺牲一个原本提供 100 经验的单位，按英雄 15 级的经验比例计算。",
    },
    lone_druid_spirit_bear: {
      axis: "attributes",
      value: add(
        "strength_gain_tooltip",
        "agility_gain_tooltip",
        "intelligence_gain_tooltip",
      ),
      note: "熊灵升一级，合计新增力量、敏捷和智力。",
    },
    marci_special_delivery: {
      axis: "levelGain",
      value: min("bonus_levels", sub("courier_max_level", B.heroLevel)),
      note: "一名与英雄同级的信使获得额外等级，受最高等级限制。",
    },
    riki_backstab: {
      axis: "xp",
      value: "bonus_xp_kill",
      note: "此项是单次击杀的额外经验，助攻经验另计。",
    },
    ringmaster_dark_carnival_souvenirs: {
      axis: "itemsGained",
      value: B.kills,
      note: "10 分钟内附近有 3 名敌方英雄阵亡，每次获得一件并及时使用。",
    },
    winter_wyvern_eldwurms_edda: {
      axis: "levelGain",
      value: 1,
      note: "获得一本古龙诗集，消耗后一个基础技能增加一级。",
      extra: { axis: "itemsGained", value: 1 },
    },
    witch_doctor_gris_gris: {
      axis: "gold",
      value: add(
        pct(B.deathGold, "death_gold_lost_reduction_pct_tooltip"),
        floor(div(B.farmTime, "gold_tick_interval_tooltip")),
      ),
      note: "持有一件护符 10 分钟，阵亡一次损失 200 金，合计可回收金钱及自然增值。",
      extra: { axis: "itemsGained", value: 1 },
    },
    muerta_supernatural: {
      axis: "stackProgress",
      value: div(100, "max_stacks"),
      note: "一次附近英雄阵亡，比较新增一层占上限的比例和每层技能增强。",
    },
    nevermore_necromastery: {
      axis: "stackProgress",
      value: mul(100, div("souls_per_hero_kill", "necromastery_max_souls")),
      note: "一次英雄击杀占灵魂上限的比例，另计每个灵魂的攻击力。",
    },
    oracle_diviners_deck: {
      axis: "goldPct",
      value: "gold_bonus_pct",
      note: "本次抽中愚者，取金钱收益提升比例。各牌分别比较。",
    },
  },
};
export const initial742Effects: EffectRules = {
  disable: {
    beastmaster_summon_thunderhide: {
      axis: "slowTime",
      value: unit("big_thunder_lizard_slam", "hero_duration"),
      note: "7.42 按同版雷肤兽猛击对英雄的减速时长计算。",
    },
  },
};
export const earlierEffects: EffectRules = {
  disable: {
    nyx_assassin_neuro_sting: {
      axis: "manaLoss",
      value: min(B.targetMana, pct(B.spell, "mana_burn_pct")),
      note: "基准一次 300 伤害按燃烧比例损魔。",
    },
    venomancer_plague_ward: {
      axis: "slow",
      value: pct(other("venomancer_poison_sting", "movement_speed"), 50),
      note: "按旧版说明的半效毒刺计算一次减速。",
    },
    furion_curse_of_the_forest: {
      axis: "slow",
      value: mul("slow_per_tree", B.units),
      note: "周围 3 棵树，按旧版每棵树减速叠加。",
    },
    tinker_warp_grenade: {
      axis: "root",
      value: "debuff_duration",
      extra: { axis: "push", value: warpDistance },
      note: "旧版目标距离为 600。按剩余施法距离乘技能系数估算传送距离，随后缠绕。",
    },
  },
  protect: {
    brewmaster_liquid_courage: {
      axis: "status",
      value: "status_resist",
      note: "按自身剩 20% 生命触发最高状态抗性。",
    },
    chen_zealot: {
      axis: "heal",
      value: mul(B.creepHp, "zealots"),
      note: "复活一名狂热者，以 500 生命的普通单位为基准。",
    },
    death_prophet_spirit_siphon: {
      axis: "heal",
      value: mul("damage", "haunt_duration"),
      note: "吸取同一名敌方英雄至连接结束。",
    },
    hoodwink_scurry: {
      axis: "evasion",
      value: mul(
        "evasion_multiplier",
        other("hoodwink_mistwoods_wayfarer", "redirect_chance"),
      ),
      note: "靠近树木，按旧版施放期间的转向概率计。",
    },
    pugna_life_drain: {
      axis: "heal",
      value: min(B.targetMissingHp, mul("ally_healing", "AbilityChannelTime")),
      note: "持续汲取为友军治疗，最多填满 1,000 点缺失生命。",
    },
    beastmaster_drums_of_slom: {
      axis: "heal",
      value: pct("base_damage", "heal_pct"),
      note: "一次战鼓命中英雄，折算本体单次获得的治疗。",
    },
    lycan_wolf_bite: {
      axis: "leech",
      value: "lifesteal_percent",
      note: "按旧版撕咬赋予双方的吸血比例计。",
    },
    leshrac_greater_lightning_storm: {
      axis: "saveTime",
      value: "duration",
      note: "按虚无期间物理免疫的时间计。",
    },
  },
  mobility: {
    brewmaster_liquid_courage: {
      axis: "speedPct",
      value: div(sub("max_speed", "min_speed"), 2),
      note: "低血时各经历一个加速和减速周期，计算净平均速度加成。",
    },
    death_prophet_witchcraft: {
      axis: "speedPct",
      value: "movement_speed_pct",
      note: "按旧版基础移速加成与 15 级成长合计。",
    },
    sandking_burrowstrike: {
      axis: "travelSpeed",
      value: "burrow_speed",
      note: "按旧版掘地移动速度计。",
    },
    leshrac_greater_lightning_storm: {
      axis: "speedPct",
      value: "slow",
      note: "旧版自身获得对应的移速增益，取敌人减速的幅度。",
    },
    meepo_megameepo_fling: {
      axis: "distance",
      value: min(B.travel, "AbilityCastRange"),
      note: "旧版投掷一名分身 600 距离，受射程限制。",
    },
  },
  intel: {
    pugna_life_drain: {
      axis: "sightTime",
      value: "AbilityChannelTime",
      note: "全程引导，维持对敌方目标的视野。",
    },
    furion_curse_of_the_forest: {
      axis: "sightTime",
      value: "duration",
      note: "旧版诅咒持续期内被施法的英雄在迷雾中显形。",
    },
  },
  forces: {
    chen_zealot: {
      axis: "count",
      value: "zealots",
      note: "按旧版可维持的狂热者数量比较。",
    },
  },
  empower: {
    chen_holy_persuasion: {
      axis: "attackPct",
      value: "damage_bonus",
      note: "旧版劝化后被控制单位获得的输出加成。",
    },
    death_prophet_witchcraft: {
      axis: "cooldownPct",
      value: growth("cooldown_reduction_pct"),
      note: "旧版到 15 级获得的累计冷却缩减。",
    },
    lycan_apex_predator: {
      axis: "outgoing",
      value: "damage_amp",
      note: "本体攻击一个中立生物，计额外增伤。",
    },
    meepo_megameepo: {
      axis: "statBonus",
      value: pct(add(B.str, B.agi, B.int), "stats_pct"),
      note: "肩上有一名分身，其三项属性各为 100，计继承的属性总和。",
    },
  },
  growth: {
    chaos_knight_fundamental_forging: {
      axis: "itemsGained",
      value: 1,
      note: "获取一件中立物品时获得一份额外附魔。",
    },
  },
};
