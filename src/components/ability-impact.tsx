import {
  IMPACT_LABELS,
  IMPACT_AXIS,
  IMPACT_SCALES,
  type Impact,
  type ImpactRole,
  type ImpactRow,
} from "@/domain/ability-purpose/impact";
import { AIM, COST, RECOVERY } from "@/domain/ability-purpose/output";
import {
  calcKey,
  RATING_AXES,
  type RatedMeasure,
} from "@/domain/ability-purpose/ratings";
import { PURPOSE_ROLES } from "@/domain/ability-purpose/taxonomy";
import { useTranslations } from "@/i18n/provider";

const descriptions: Record<ImpactRole, string> = {
  disable:
    "按限制行动的程度换算成眩晕秒数。缠绕按 55%，沉默按 65%。重叠部分只计剩余影响，再看覆盖、命中和免疫。",
  protect:
    "在 5 秒内承受 3 次 150 点普攻和 1 次 300 点技能伤害。计算能恢复或避免的伤害，并折算驱散、免死和救援条件。",
  mobility:
    "按 5 秒内多移动的距离计。长途传送统一取 2,400，准备、飞行、地形和落点限制都会影响结果。",
  intel:
    "按有效情报时间计，时长越长，继续延长的收益越小。视野半径、真视、渐隐时间和暴露条件分别折算。",
  forces:
    "每个单位按攻击效率 75%、耐久 25% 折算，再计数量、持续时间、能否操控和对建筑的效果。",
  empower:
    "比较 5 秒内多出的普攻和技能收益。计入攻速与攻击力的联动、可强化次数、回蓝及冷却缩减。",
  growth:
    "按 10 分钟从 10 级升至 15 级、60 次补刀、2 次击杀、1 次助攻及 1 次阵亡计。100 金或 200 经验各折 1 点，叠层按上限和损失结算。",
};

const roles = Object.keys(IMPACT_AXIS) as ImpactRole[];
export function ImpactGuide({ columns }: { columns: readonly string[] }) {
  const t = useTranslations();
  const primary = columns.includes(calcKey("primary"));
  const selected = roles.filter(
    (role) => primary || columns.includes(calcKey(role)),
  );
  if (!selected.length) return null;
  return (
    <div className="space-y-1" data-impact-guide="">
      {selected.some((r) => r !== "growth") && (
        <p>
          {t("按实际间隔和耗蓝与参照值比较。低于参照值加分，高于参照值减分。")}
        </p>
      )}
      {selected.map((role) => {
        const config = PURPOSE_ROLES[role];
        const scale = role !== "growth" && IMPACT_SCALES[role];
        return (
          <p key={role} data-impact-guide-role={role}>
            <strong style={{ color: config.color }}>{t(config.label)}</strong>
            {" · "}
            {t(descriptions[role])}{" "}
            {scale
              ? t(
                  "冷却参照 {seconds} 秒，耗蓝参照 {mana} 点，调整上限分别为 ±{timeWeight}% 和 ±{costWeight}%。",
                  {
                    seconds: scale[0],
                    mana: scale[1],
                    timeWeight: Math.round(100 * scale[2]),
                    costWeight: Math.round(100 * scale[3]),
                  },
                )
              : t("按触发次数计收益，冷却只限制可用次数。")}
          </p>
        );
      })}
    </div>
  );
}

// A very short disable may be below 0.01s. Keep it distinct from a real zero.
const fmt = (n: number) =>
  String(Number(n.toFixed(Math.abs(n) < 0.1 ? 4 : Math.abs(n) < 1 ? 3 : 2)));
const multiplier = (value: number) => "×" + value.toFixed(3);
export function ImpactBreakdown({
  role,
  impact,
  factor,
}: {
  role: ImpactRole;
  impact: Impact;
  factor: RatedMeasure;
}) {
  const t = useTranslations();
  const { terms, modifiers, resource, aim } = impact;
  const [label, unit] = RATING_AXES[factor.axis];
  const suffix = unit === "s" ? t("秒") : unit;
  const seconds = (v: number) => fmt(v) + t("秒");
  const describe = ({ key, args = [] }: ImpactRow) =>
    t(
      IMPACT_LABELS[key],
      Object.fromEntries(args.map((v, i) => ["abc"[i], fmt(v)])),
    );
  const row =
    "grid grid-cols-[minmax(0,1fr)_max-content] items-baseline gap-x-3 [&>:nth-child(2)]:whitespace-nowrap [&>:nth-child(2)]:text-right";
  return (
    <div
      data-impact-breakdown={role}
      className="space-y-1 border-y border-white/10 py-1.5 leading-4"
    >
      <div className={row}>
        <strong>
          {t("分项合计")} {fmt(impact.base)}
          {suffix}
        </strong>
        <span className="text-[var(--text-secondary)]">{t("分项数值")}</span>
      </div>
      {terms.map((term, i) => (
        <div key={i} className={row} data-impact-term={term.key}>
          <span>{describe(term)}</span>
          <span>{fmt(term.value)}</span>
        </div>
      ))}
      {(modifiers.length > 0 || resource || aim) && (
        <div className="space-y-0.5 border-t border-white/10 pt-1">
          {modifiers.map((mod, i) => (
            <div
              key={i}
              className={mod.value === 1 ? undefined : row}
              data-impact-factor={mod.key}
            >
              <span>{describe(mod)}</span>
              {mod.value !== 1 && <strong>{multiplier(mod.value)}</strong>}
            </div>
          ))}
          {aim && (
            <div className={row} data-impact-factor="aim">
              <span>
                {[
                  t(AIM[aim.kind][0]),
                  aim.predict > 0 &&
                    t("预判 {time}", { time: seconds(aim.predict) }),
                  aim.hold > 0 &&
                    t("蓄力或引导 {time}", { time: seconds(aim.hold) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <strong>{multiplier(aim.value)}</strong>
            </div>
          )}
          {resource && (
            <>
              <div className={row} data-impact-factor="cooldown">
                <span>
                  {t(RECOVERY[resource.recovery])} ·{" "}
                  {seconds(resource.interval)}
                </span>
                <strong>{multiplier(resource.cooldownFactor)}</strong>
              </div>
              <div className={row} data-impact-factor="mana">
                <span>
                  {t(COST[resource.cost])} ·{" "}
                  {resource.manaFormula && resource.manaFormula + " ≈ "}
                  {fmt(resource.mana)} {resource.usesHealth && t("消耗生命")}
                </span>
                <strong>{multiplier(resource.manaFactor)}</strong>
              </div>
              {resource.usesHealth && (
                <p className="text-[var(--text-secondary)]">
                  {t("有生命代价，耗蓝系数最高为 1。")}
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-between gap-x-2 border-t border-white/10 pt-1.5">
        <strong>
          {t(label)} {fmt(factor.value)}
          {suffix}
        </strong>
        <span>
          {t("样本")} {factor.count} · {t("百分位")}{" "}
          <strong>{fmt(factor.percentile)}</strong>
        </span>
      </div>
      {(resource || aim || modifiers.some((m) => m.value !== 1)) && (
        <p className="text-[var(--text-secondary)]">
          {t("数值为场景折算，系数按未舍入值相乘。")}
        </p>
      )}
    </div>
  );
}
