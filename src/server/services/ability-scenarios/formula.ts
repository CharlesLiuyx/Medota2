import type { attributeRules } from "@/domain/attribute-rules";
import { B } from "@/domain/ability-purpose/benchmark";

/** A string is a reviewed field on the current ability, never a formula to parse.
 * The same expression produces the number and its trace for the score popover. */
export type Input = (
  field: string,
  options?: {
    growthOnly?: boolean;
    parentLevel?: boolean;
    rankOwner?: string;
    owner?: string;
    ranks?: "extended" | "orb" | "orbLevel";
    attribute?: keyof NonNullable<ReturnType<typeof attributeRules>>;
  },
) => number | undefined;
type Result = { value: number; formula: string };
export type Expr = string | number | ((read: Input) => Result | undefined);

const number = (v: number | undefined): Result | undefined =>
  v !== undefined && Number.isFinite(v)
    ? { value: v, formula: String(Number(v.toFixed(8))) }
    : undefined;
export function evaluate(expr: Expr, read: Input): Result | undefined {
  if (typeof expr === "function") return expr(read);
  return number(typeof expr === "number" ? expr : read(expr));
}

export const other =
  (owner: string, field: string): Expr =>
  (read) =>
    number(read(field, { owner }));
export const atRankOf =
  (rankOwner: string, field: string): Expr =>
  (read) =>
    number(read(field, { rankOwner }));
export const unit =
  (owner: string, field: string): Expr =>
  (read) =>
    number(read(field, { owner, parentLevel: true }));
export const growth =
  (field: string): Expr =>
  (read) =>
    number(read(field, { growthOnly: true }));
export const attribute =
  (key: keyof NonNullable<ReturnType<typeof attributeRules>>): Expr =>
  (read) =>
    number(read(key, { attribute: key }));
export const rank =
  (field: string): Expr =>
  (read) =>
    number(read(field, { ranks: "extended" }));
export const orb =
  (field: string): Expr =>
  (read) =>
    number(read(field, { ranks: "orb" }));

function compute(
  args: readonly Expr[],
  calculate: (...values: number[]) => number,
  render: (...labels: string[]) => string,
): Expr {
  return (read) => {
    const inputs: Result[] = [];
    for (const arg of args) {
      const result = evaluate(arg, read);
      if (!result) return;
      inputs.push(result);
    }
    const value = calculate(...inputs.map((i) => i.value));
    if (Number.isFinite(value))
      return { value, formula: render(...inputs.map((i) => i.formula)) };
  };
}
export const add = (...terms: Expr[]) =>
  compute(
    terms,
    (...n) => n.reduce((x, y) => x + y, 0),
    (...f) => "(" + f.join(" + ") + ")",
  );
export const sub = (a: Expr, b: Expr) =>
  compute(
    [a, b],
    (x, y) => x - y,
    (x, y) => "(" + x + " − " + y + ")",
  );
export const mul = (...terms: Expr[]) =>
  compute(
    terms,
    (...n) => n.reduce((x, y) => x * y, 1),
    (...f) => "(" + f.join(" × ") + ")",
  );
export const div = (a: Expr, b: Expr) =>
  compute(
    [a, b],
    (x, y) => x / y,
    (x, y) => "(" + x + " ÷ " + y + ")",
  );
export const pct = (a: Expr, percent: Expr) =>
  compute(
    [a, percent],
    (x, y) => (x * y) / 100,
    (x, y) => "(" + x + " × " + y + "%)",
  );
export const min = (...terms: Expr[]) =>
  compute(terms, Math.min, (...f) => "min(" + f.join(", ") + ")");
export const max = (...terms: Expr[]) =>
  compute(terms, Math.max, (...f) => "max(" + f.join(", ") + ")");
// The same movement must drive damage and control on a single target.
export const travelRatio = (cap: Expr) => min(1, div(B.travel, cap));

export const floor = (a: Expr) =>
  compute(
    [a],
    (x) => Math.floor(x + 1e-9),
    (x) => "⌊" + x + "⌋",
  );
export const ceil = (a: Expr) =>
  compute(
    [a],
    (x) => Math.ceil(x - 1e-9),
    (x) => "⌈" + x + "⌉",
  );
export const abs = (a: Expr) => compute([a], Math.abs, (x) => "|" + x + "|");
export const mean = (a: Expr, b: Expr) => div(add(a, b), 2);
export const over = (a: Expr, b: Expr) =>
  compute(
    [a, b],
    (x, y) => Number(x > y),
    (x, y) => `1[${x} > ${y}]`,
  );
export const atMost = (a: Expr, b: Expr) =>
  compute(
    [a, b],
    (x, y) => Number(x <= y),
    (x, y) => `1[${x} ≤ ${y}]`,
  );
export const crit = (mult: Expr) => pct(B.attack, sub(mult, 100));
export const haste = (bonus: Expr) => add(1, div(bonus, 100));
export const series = (first: Expr, step: Expr, count: Expr) =>
  mul(count, add(first, div(mul(step, sub(count, 1)), 2)));

// A changed or corrupt interval must never produce an unbounded tick loop.
const validTicks = (n: number) => Number.isInteger(n) && n > 0 && n <= 10000;

/** First impact at t=0. A single hit has no waiting interval. */
export const hitSpan =
  (count: Expr, interval: Expr): Expr =>
  (read) => {
    const n = evaluate(count, read);
    if (!n || !validTicks(n.value)) return;
    if (n.value === 1) return number(1);
    const dt = evaluate(interval, read);
    if (!dt || dt.value <= 0) return;
    return {
      value: (n.value - 1) * dt.value,
      formula: `(${n.formula} − 1) × ${dt.formula}`,
    };
  };

export function drain(
  base: Expr,
  percent: Expr,
  duration: Expr,
  interval: Expr,
  taken: number,
) {
  return compute(
    [base, percent, interval, floor(div(duration, interval))],
    (flat, p, dt, n) => {
      if (!validTicks(n) || dt <= 0 || p < 0 || flat < 0) return NaN;
      let total = 0;
      for (let i = 0; i < n; i++) {
        const hp = Math.max(0, B.targetHp - total * taken);
        total += (flat + (hp * p) / 100) * dt;
      }
      return total;
    },
    (flat, p, dt, n) => `Σ[(${flat} + HP × ${p}%) × ${dt}] · n = ${n}`,
  );
}

export function rising(
  increase: Expr,
  cap: Expr,
  duration: Expr,
  interval: Expr,
) {
  return compute(
    [increase, cap, interval, floor(div(duration, interval))],
    (step, limit, dt, n) => {
      if (!validTicks(n) || dt <= 0 || step <= 0 || limit <= 0) return NaN;
      let total = 0;
      for (let i = 1; i <= n; i++) total += Math.min(step * i, limit) * dt;
      return total;
    },
    (step, limit, dt, n) =>
      `Σ[min(${step} × i, ${limit}) × ${dt}] · i = 1…${n}`,
  );
}

export function curse(
  dps: Expr,
  duration: Expr,
  ticks: Expr,
  percent: Expr,
  taken: number,
) {
  return compute(
    [dps, duration, ticks, percent],
    (damage, seconds, n, p) => {
      if (!validTicks(n) || seconds <= 0 || damage < 0 || p < 0) return NaN;
      let total = 0;
      for (let i = 0; i < n; i++) {
        total += (damage * seconds) / n;
        total += (Math.min(B.targetHp, B.spell + total * taken) * p) / 100;
      }
      return total;
    },
    (damage, seconds, n, p) =>
      `${damage} × ${seconds} + Σ[ΔHP × ${p}%] · n = ${n}`,
  );
}

export const reached = (threshold: Expr) =>
  compute(
    [threshold],
    (x) => Number(B.heroLevel >= x),
    (x) => `1[${B.heroLevel} ≥ ${x}]`,
  );
export const orbLevel = (): Expr => (read) =>
  number(read("max_level", { owner: "invoker_quas", ranks: "orbLevel" }));
export const multi = (chance: Expr) =>
  compute(
    [chance, "strength_for_one_pct", "one_tooltip"],
    (x, step, bonus) =>
      x > 0 && step > 0
        ? Math.min(100, x + Math.floor(B.str / step) * bonus)
        : 0,
    (x, step, bonus) =>
      Number(x) === 0
        ? "0"
        : `min(100, ${x} + ⌊${B.str} ÷ ${step}⌋ × ${bonus})`,
  );
