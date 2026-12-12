import { attributeRules } from "@/domain/attribute-rules";
import type { Translator } from "@/i18n/messages";

// Only call after the selected release supplies a reviewed formula.
const labels: Record<string, string> = {
  strength: "每点力量增加 {hp} 点生命上限和 0.1 点/秒生命恢复。",
  agility: "每点敏捷增加 0.16 点护甲和 1 点攻击速度。",
  intelligence:
    "每点智力增加 12 点魔法上限、0.05 点/秒魔法恢复和 {resistance} 个百分点基础魔法抗性。",
  health: "生命上限 = 基础生命 + {hp} × 力量 + 固定生命加成",
  "health-regen": "生命恢复 = 基础生命恢复 + 0.1 × 力量 + 固定生命恢复加成",
  mana: "魔法上限 = 基础魔法 + 12 × 智力 + 固定魔法加成",
  "mana-regen": "魔法恢复 = 基础魔法恢复 + 0.05 × 智力 + 固定魔法恢复加成",
  "all-attributes": "每点全属性各加 1 点力量、敏捷和智力。",
  "magic-resistance": "承受魔法伤害 = 原伤害 × (1 − 有效魔法抗性)",
  "status-resistance": "持续时间 = 基础时长 × (1 − 有效状态抗性)",
  "slow-resistance": "减速强度 = 原强度 × (1 − 有效减速抗性)",
  evasion: "命中率 = 1 − 有效闪避率",
  lifesteal: "回复生命 = 可吸血的普攻伤害 × 吸血比例",
  "critical-chance": "平均伤害倍率 = 1 + 暴击概率 × (暴击倍率 − 1)",
  "critical-multiplier": "暴击伤害 = 可暴击的攻击伤害 × 暴击倍率",
  "cooldown-reduction": "冷却时间 = 基础冷却 × (1 − 有效冷却时间降低比例)",
  armor: "物理减伤率 = 0.06 × 总护甲 ÷ (1 + 0.06 × ｜总护甲｜)",
  "attack-speed": "每秒攻击次数 = 有效攻速 ÷ (100 × 基础攻击间隔)",
  "attack-interval": "实际间隔 = 基础攻击间隔 × 100 ÷ 有效攻速",
};

export function attributeFormulaText(
  t: Translator,
  id: string,
  commit: string,
  raw?: string,
) {
  if (
    id === "attack-interval" &&
    raw &&
    /^\d+(?:\.\d+)?$/u.test(raw) &&
    Number(raw) > 0 &&
    Number.isFinite(Number(raw))
  ) {
    return t("实际间隔 = {seconds} 秒 × 100 ÷ 有效攻速", {
      seconds: String(Number(raw)),
    });
  }
  const rules = attributeRules(commit);
  return rules && labels[id]
    ? t(labels[id], {
        hp: String(rules.healthPerStrength),
        resistance: String(rules.resistancePerIntelligence),
      })
    : undefined;
}
