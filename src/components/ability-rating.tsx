import { B, type CalculationBasis } from "@/domain/ability-purpose/benchmark";
import {
  AIM,
  COST,
  FOOTPRINT,
  OUTPUT_SCALE,
  RECOVERY,
  outputFactors,
  type OutputInputs,
} from "@/domain/ability-purpose/output";
import { useTranslations } from "@/i18n/provider";
import { formatCatalogNumberText } from "@/presentation/catalog-table";
import {
  calcKey,
  isOutputColumn,
  type AbilityCalculation,
  type RatedMeasure,
} from "@/domain/ability-purpose/ratings";
import type { StrengthLevel } from "@/domain/ability-purpose/strength";
import { PURPOSE_ROLES } from "@/domain/ability-purpose/taxonomy";
import { ImpactBreakdown, ImpactGuide } from "./ability-impact";
import { DamageType } from "./damage-type";
import { HoverTooltip } from "./ui/hover-tooltip";
import type { CatalogTableEntry } from "./entity-catalog-table";

const reasons = {
  inactive: "所选等级尚未获得这项效果。",
  level: "技能没有所选等级。",
  base: "这项作用需要当前口径未启用的天赋或升级。",
  sample: "缺少同单位的可比参数，或同版同级样本少于两个。",
  damage: "无法确认单个目标受到的伤害总量。",
  timing: "缺少有效的伤害时长，无法计算每秒伤害。",
  damageType: "伤害类型缺失或冲突，无法计算减免后 DPS。",
  effect: "缺少可核实的效果参数或适用条件，无法计算该项综合分。",
  resources: "缺少可核实的冷却、触发间隔或耗蓝，无法计算综合分。",
  delivery: "伤害范围或命中条件尚未核实，无法计算输出综合分。",
};

function display(value: number, decimals?: number) {
  if (decimals !== undefined)
    return formatCatalogNumberText(String(value), decimals);
  return String(Number(value.toFixed(2)));
}

function roundedResult(value: number, digits = 2) {
  const rounded = Number(value.toFixed(digits));
  return `${Math.abs(rounded - value) < 1e-9 ? "=" : "≈"} ${rounded}`;
}

// Show the actual fraction for non-integral windows. Using a duration
// rounded to two decimals can yield a different displayed quotient.
function rateFormula(amount: number, seconds: number, dps: number) {
  const numerator = display(amount);
  const time = Number(seconds.toFixed(4));
  const result = display(dps);
  const exact = Math.abs(Number(numerator) - time * Number(result)) < 1e-8;
  return `${numerator} ÷ ${time} ${exact ? "=" : "≈"} ${result}`;
}

const castNote = "单个敌方英雄承受一次完整施放的固定伤害。蓄力技能按蓄满计算。";
const scoreNote =
  "减免后 DPS 乘以冷却、耗蓝、覆盖和命中系数，得到折算输出。它在同版、同等级、同口径中的百分位就是输出综合分。";
const targetNote = "目标护甲 {armor}，有效魔抗 {resistance}%。";
const defenses = { armor: B.targetArmor, resistance: B.targetMagicResistance };
const typeLabels = {
  physical: "物理伤害",
  magical: "魔法伤害",
  pure: "纯粹伤害",
};

function OutputBreakdown({
  input,
  effectiveDps,
  factor,
}: {
  input: OutputInputs;
  effectiveDps: number;
  factor: RatedMeasure;
}) {
  const t = useTranslations();
  const f = outputFactors(input);
  const {
    interval,
    recovery,
    mana,
    cost,
    shape,
    size,
    share,
    aim,
    predict,
    hold,
  } = input;
  const seconds = (v: number) => display(v) + t("秒");
  const hint = [
    t(AIM[aim][0]),
    ...(predict > 0 ? [t("预判 {time}", { time: seconds(predict) })] : []),
    ...(hold > 0 ? [t("蓄力或引导 {time}", { time: seconds(hold) })] : []),
  ];
  const items = [
    [t("冷却"), t(RECOVERY[recovery]) + " · " + seconds(interval), f.cooldown],
    [
      t("耗蓝"),
      t(COST[cost]) +
        " · " +
        display(mana) +
        (input.usesHealth ? " · " + t("消耗生命") : ""),
      f.mana,
    ],
    [
      t("覆盖"),
      t(FOOTPRINT[shape]) +
        (size !== undefined ? " · " + display(size) : "") +
        (share < 1
          ? " · " + t("附加比例 {ratio}%", { ratio: display(share * 100) })
          : ""),
      f.coverage,
    ],
    [t("命中难度"), hint.join(" · "), f.ease],
  ] as const;
  return (
    <div
      data-output-breakdown=""
      className="space-y-1 border-y border-white/10 py-1.5 max-sm:leading-4"
    >
      <div className="flex flex-wrap justify-between gap-x-2">
        <strong>
          {t("减免后 DPS")} {display(effectiveDps)}
        </strong>
        <span className="text-[var(--text-secondary)]">{t("评分系数")}</span>
      </div>
      {items.map(([name, detail, multiplier]) => (
        <div
          key={name}
          data-output-factor={name}
          className="grid grid-cols-[5em_minmax(0,1fr)_auto] items-baseline gap-x-2"
        >
          <span className="text-[var(--text-secondary)]">{name}</span>
          <span>{detail}</span>
          <strong className="text-right">{"×" + multiplier.toFixed(3)}</strong>
        </div>
      ))}
      <div className="flex flex-wrap justify-between gap-x-2 border-t border-white/10 pt-1.5">
        <strong>
          {t("折算输出")} {display(factor.value)}
        </strong>
        <span>
          {t("样本")} {factor.count} · {t("百分位")}{" "}
          <strong>{display(factor.percentile)}</strong>
        </span>
      </div>
      {input.manaFormula && (
        <p className="text-[var(--text-secondary)]">
          {t("耗蓝")} · {input.manaFormula} {roundedResult(mana)}
        </p>
      )}
      {input.usesHealth && (
        <p className="text-[var(--text-secondary)]">
          {t("有生命代价，耗蓝系数最高为 1。")}
        </p>
      )}
      <p className="text-[var(--text-secondary)]">
        {t("四项系数连乘。命中系数是场景估计，并非实测命中率。")}
      </p>
    </div>
  );
}

function CalculationDetails({
  label,
  cell,
}: {
  label: string;
  cell: AbilityCalculation;
}) {
  const t = useTranslations();
  const role = PURPOSE_ROLES[cell.role];
  if ("reason" in cell)
    return (
      <div
        className="p-3 text-xs leading-5"
        data-calculation-missing={cell.reason}
      >
        <strong style={{ color: role.color }}>{label}</strong>
        <p>{t(reasons[cell.reason])}</p>
      </div>
    );
  const { level, value, factors, damage, scenario } = cell;
  return (
    <div
      className={
        cell.impact
          ? "space-y-1.5 p-3 text-xs leading-4 tabular-nums [overflow-wrap:anywhere] max-sm:p-0"
          : "space-y-2 p-3 text-xs leading-5 tabular-nums [overflow-wrap:anywhere]"
      }
      data-calculation-detail={cell.role}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <strong style={{ color: role.color }}>
          {label} · {display(value)}
        </strong>
        <span className="text-[var(--text-secondary)]">
          {t(role.label)} ·{" "}
          {scenario?.unlock === "shard"
            ? t("魔晶解锁")
            : scenario?.unlock === "scepter"
              ? t("神杖解锁")
              : t("基础配置")}{" "}
          · {t("{level} 级", { level })}
        </span>
      </div>
      {cell.output && damage?.effectiveDps !== undefined && factors?.[0] ? (
        <OutputBreakdown
          input={cell.output}
          effectiveDps={damage.effectiveDps}
          factor={factors[0]}
        />
      ) : (
        cell.impact &&
        cell.role !== "damage" &&
        factors?.[0] && (
          <ImpactBreakdown
            role={cell.role}
            impact={cell.impact}
            factor={factors[0]}
          />
        )
      )}
      {(scenario?.note || scenario?.progression) && (
        <div className="border-l-2 border-white/20 pl-2" data-scenario-note="">
          <span className="font-semibold" style={{ color: role.color }}>
            ≈ {cell.impact ? t("条件分项") : t("基准场景")} ·{" "}
          </span>
          {scenario.note && t(scenario.note)}
          {scenario.progression && (
            <span className="block">
              {t("英雄 {level} 级成长", { level: B.heroLevel })}{" "}
              {scenario.progression.join(" · ")}
            </span>
          )}
          {scenario.formula && (
            <div className="text-[var(--text-secondary)]">
              {scenario.formula}
            </div>
          )}
        </div>
      )}
      {damage && (
        <>
          <div className="space-y-0.5">
            <p>
              {t("总伤害")} · {damage.formula}
              {damage.formula !== String(damage.total) &&
                " " + roundedResult(damage.total)}
            </p>
            {damage.seconds !== undefined && damage.dps !== undefined ? (
              <>
                {damage.timing && (
                  <p className="text-[var(--text-secondary)]">
                    {t("伤害时长")} ·{" "}
                    {damage.seconds === 1
                      ? `max(1, ${damage.timing})`
                      : damage.timing}{" "}
                    {roundedResult(damage.seconds, 4)} {t("秒")}
                  </p>
                )}
                <p>
                  {t("每秒伤害")} ·{" "}
                  {rateFormula(damage.total, damage.seconds, damage.dps)}
                </p>
                {damage.effectiveDps !== undefined &&
                damage.effectiveTotal !== undefined ? (
                  <>
                    <p className="pt-1 text-[var(--text-secondary)]">
                      {t(targetNote, defenses)}
                    </p>
                    {damage.parts?.map(({ type, raw, taken }) => (
                      <p key={type} data-damage-part={type}>
                        <DamageType
                          code={"DAMAGE_TYPE_" + type.toUpperCase()}
                          inline
                        >
                          {t(typeLabels[type])}
                        </DamageType>{" "}
                        · {display(raw)} → {display(taken)}
                      </p>
                    ))}
                    <p className="font-semibold">
                      {t("减免后 DPS")} ·{" "}
                      {rateFormula(
                        damage.effectiveTotal,
                        damage.seconds,
                        damage.effectiveDps,
                      )}
                    </p>
                    {damage.typeNote && (
                      <p className="text-[var(--text-secondary)]">
                        {t(damage.typeNote)}
                      </p>
                    )}
                  </>
                ) : (
                  <p>{t(reasons.damageType)}</p>
                )}
              </>
            ) : (
              <p>{t(reasons.timing)}</p>
            )}
          </div>
          {damage.condition && <p>{t(damage.condition)}</p>}
          {!scenario?.note && (
            <p className="text-[var(--text-secondary)]">{t(castNote)}</p>
          )}
        </>
      )}
    </div>
  );
}

export function abilityRatingField(
  key: string,
  label: string,
  cell: AbilityCalculation,
): CatalogTableEntry["fields"][number] {
  const value = "value" in cell ? cell.value : null;
  const estimated =
    "scenario" in cell &&
    Boolean(cell.scenario?.note || cell.scenario?.progression);
  const types =
    key === calcKey("effectiveDps") && "damage" in cell
      ? cell.damage?.parts
      : undefined;
  const isScore = "factors" in cell && Boolean(cell.factors);
  const color = PURPOSE_ROLES[cell.role].color;
  return {
    key,
    label,
    value: value === null ? "—" : display(value),
    sortValue: value,
    renderValue: (digits) => {
      const text = value === null ? "—" : display(value, digits);
      return (
        <HoverTooltip
          avoidAnchor
          width={"factors" in cell && cell.factors ? 412 : 360}
          buttonProps={{
            "aria-label": label + (estimated ? " ≈ " : " ") + text,
          }}
          className="cursor-help whitespace-nowrap text-left tabular-nums max-sm:text-[11px] max-sm:tracking-tight"
          content={() => <CalculationDetails label={label} cell={cell} />}
        >
          {estimated && (
            <span
              aria-hidden
              data-scenario-estimate=""
              className="mr-0.5 align-middle text-[0.94em] max-sm:mr-px max-sm:text-[9px] text-[var(--text-secondary)] before:content-['≈']"
            />
          )}
          {isScore && value !== null ? (
            <span
              data-ability-score={cell.role}
              className="inline-flex min-w-12 flex-col gap-1 align-middle font-semibold max-sm:min-w-9"
              style={{ color }}
            >
              {text}
              <span
                aria-hidden
                className="h-0.5 overflow-hidden rounded-full bg-white/10"
              >
                <span
                  className="block h-full bg-current"
                  style={{ width: `${value}%` }}
                />
              </span>
            </span>
          ) : (
            <span
              className={
                value === null
                  ? "text-[var(--text-muted)]"
                  : "border-b border-dotted border-white/30"
              }
            >
              {text}
            </span>
          )}
          {types && (
            <span
              aria-hidden
              data-dps-types=""
              className="ml-1 hidden items-center gap-px align-middle sm:inline-flex"
            >
              {types.map(({ type }) => (
                <DamageType
                  key={type}
                  code={"DAMAGE_TYPE_" + type.toUpperCase()}
                />
              ))}
            </span>
          )}
        </HoverTooltip>
      );
    },
  };
}

export function AbilityRatingInfo({
  basis,
  onBasis,
  level,
  columns,
  coverage,
}: {
  basis?: CalculationBasis;
  onBasis: (basis: CalculationBasis) => void;
  level: StrengthLevel;
  columns: string[];
  coverage?: { count: number; total: number };
}) {
  const t = useTranslations();
  const output = columns.some(
    (key) =>
      isOutputColumn(key) ||
      key === calcKey("damage") ||
      key === calcKey("primary"),
  );
  return (
    <div className="mb-1 flex min-h-6 flex-wrap items-start gap-x-2 gap-y-1 text-[11px] leading-5 text-[var(--text-secondary)] sm:mb-2 sm:gap-x-3">
      {basis && (
        <div
          className="inline-flex gap-px rounded bg-white/[.04] p-0.5"
          role="group"
          aria-label={t("计算口径")}
        >
          {(["standard", "fixed"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={basis === value}
              data-rating-basis={value}
              className="cursor-pointer rounded-sm px-2 hover:text-[var(--text-primary)] aria-pressed:bg-white/10 aria-pressed:text-[var(--text-primary)] aria-pressed:font-semibold"
              onClick={() => onBasis(value)}
            >
              {value === "standard" ? t("基准场景") : t("仅固定值")}
            </button>
          ))}
        </div>
      )}
      <details data-ability-calculations className="min-w-0 pt-0.5">
        <summary className="w-fit cursor-pointer hover:text-[var(--text-primary)]">
          <span className="hidden sm:inline">
            {t("综合分 0–100")} ·{" "}
            {basis === "standard" ? t("≈ 场景估算") : t("基础配置")} ·{" "}
            {level === "max" ? t("满级") : t("{level} 级", { level })}
            {coverage && " · "}
          </span>
          {coverage && t("可评分 {count}/{total}", coverage)}
          <span className="ml-2 text-[var(--text-muted)] sm:ml-3">
            {t("计算说明")}
          </span>
        </summary>
        <div className="mt-1 max-w-4xl space-y-1 border-l-2 border-white/15 pl-3">
          <p className="sm:hidden">
            {t("综合分 0–100")} ·{" "}
            {level === "max" ? t("满级") : t("{level} 级", { level })}
          </p>
          <p>
            {t(
              "点计算列表头可从高到低排序。悬停或点数值查看分项、样本数与计算过程。",
            )}
          </p>
          {basis === "standard" && (
            <>
              <p>
                {t(
                  "带 ≈ 的数值来自基准场景。悬停可查看每项假设。同版比较包含神杖或魔晶单独解锁的技能，不叠加可选升级。",
                )}
              </p>
              <p>
                {t(
                  "英雄 {level} 级，三围各 {stat}，攻击力 {attack}，每秒攻击 1 次，移速 {speed}。自身生命 1,000/2,000，魔法 750/1,500。",
                  {
                    level: B.heroLevel,
                    stat: B.str,
                    attack: B.attack,
                    speed: B.speed,
                  },
                )}
              </p>
              <p>
                {t(
                  "目标生命 1,000/2,000，魔法 500/1,000。单次来袭普攻 150、技能 300，移动 600 距离。未指定时按 5 秒观察，随机多段按最多 3 次有效命中估算。",
                )}
              </p>
              <p>
                {t(
                  "英雄等级只影响属性成长，技能按所选等级计算。目标在整段结算中持续有效，总伤害可超过其当前生命。",
                )}
              </p>
            </>
          )}
          <p>
            {t(
              "每项与同版、同等级口径下有该项的技能比较。百分位等于较弱样本占比加上同值样本占比的一半。搜索、筛选和翻页不改变基准。",
            )}
          </p>
          <p>
            {t(
              "分项先换算到同一单位，再相加并乘以各项系数。综合分取折算结果在同作用中的百分位。主作用分取对应的综合分。",
            )}
          </p>
          <p>{t("缺少必要参数或样本少于两个时留空。系数是场景估算。")}</p>
          {basis === "fixed" && (
            <p>
              {t(
                "仅固定值使用基础配置的固定参数。各类折算仍使用相同的参照条件。",
              )}
            </p>
          )}
          <ImpactGuide columns={columns} />
          {output && (
            <>
              <p>
                {t(
                  basis === "standard"
                    ? "总伤害取单个目标在一次施放或触发中承受的减免前伤害。普通攻击增益只计额外部分。"
                    : castNote,
                )}
              </p>
              <p>
                {t(
                  "每秒伤害按减免前伤害计算。瞬发或不足 1 秒按 1 秒算，例如瞬发 300 点就是 300 DPS。持续伤害按生效时长平均，冷却、充能和命中前的等待时间不计入。",
                )}
              </p>
              <p>
                <strong>{t(scoreNote)}</strong>{" "}
                {basis === "fixed" &&
                  t("仅固定值限定伤害来源，覆盖和命中仍按统一模型估算。")}
              </p>
              <p>
                {t(
                  "冷却和耗蓝的参照值分别是 {cooldown} 秒和 {mana} 点。低于参照值加分，高于参照值减分，最多分别调整 {timeWeight}% 和 {costWeight}%。充能看恢复时间，被动看触发条件，持续施法按实际消耗计算。",
                  {
                    cooldown: OUTPUT_SCALE.cooldown,
                    mana: OUTPUT_SCALE.mana,
                    timeWeight: 100 * OUTPUT_SCALE.cooldownWeight,
                    costWeight: 100 * OUTPUT_SCALE.manaWeight,
                  },
                )}
              </p>
              <p>
                {t(
                  "覆盖最多加 {bonus}%，取决于伤害半径、路径宽度、弹跳和额外目标。单体和分摊伤害不加分。命中系数根据瞄准、拦截、触发条件与持续命中的难度估算，计入前摇、弹道、延迟和引导。",
                  { bonus: 100 * OUTPUT_SCALE.coverageWeight },
                )}
              </p>
              <p>
                {t(targetNote, defenses)}{" "}
                {t(
                  "物理伤害按护甲减免，魔法伤害按魔抗减免，纯粹伤害全额计入。混合伤害分段计算。总伤害仅供参考。",
                )}
              </p>
            </>
          )}
        </div>
      </details>
    </div>
  );
}
