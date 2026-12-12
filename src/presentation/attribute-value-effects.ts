import { attributeRules } from "@/domain/attribute-rules";
/** Known, version-reviewed primary-attribute contributions; never treat a bonus as the final panel. */
export function attributeValueEffects(
  id: string,
  raw: string | undefined,
  commit: string | null,
) {
  const rules = attributeRules(commit);
  if (!rules || !raw || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(raw.trim()))
    return [];
  const value = Number(raw);
  if (!Number.isFinite(value)) return [];
  const rates: Record<string, Array<[string, number, string]>> = {
    strength: [
      ["生命上限", rules.healthPerStrength, "点"],
      ["生命恢复", rules.regenPerStrength, "点/秒"],
    ],
    agility: [
      ["护甲", rules.armorPerAgility, "点"],
      ["攻击速度", rules.attackSpeedPerAgility, "点"],
    ],
    intelligence: [
      ["魔法上限", rules.manaPerIntelligence, "点"],
      ["魔法恢复", rules.regenPerIntelligence, "点/秒"],
      ["基础魔法抗性", rules.resistancePerIntelligence, "百分点"],
    ],
  };
  return (rates[id] ?? []).map(([label, rate, unit]) => ({
    label,
    unit,
    expression: `${value} × ${rate} = ${Number((value * rate).toFixed(10))}`,
  }));
}
