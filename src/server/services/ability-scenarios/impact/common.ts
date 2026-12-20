import { B } from "@/domain/ability-purpose/benchmark";
import {
  IMPACT_SCALES,
  type Impact,
  type ImpactKey,
  type ImpactRole,
  type ImpactRow,
} from "@/domain/ability-purpose/impact";
import {
  costFactor,
  coverageFactor,
  deliveryFactors,
} from "@/domain/ability-purpose/output";
import {
  lowerIsBetter,
  type Measure,
  type RatingAxis,
} from "@/domain/ability-purpose/ratings";
import { delivery, resources, type Use } from "../output";
import { deliveries, type Delivery } from "../output-delivery";
import { evaluate, type Expr, type Input } from "../formula";
import type { SourceFields } from "../source";

export type Rule = (c: Context) => void;
export type Rules = Readonly<Record<string, Rule>>;
export const clamp = (value: number, max = 1) =>
  Math.max(0, Math.min(value, max));
export const unavailable = Symbol("missing role parameter");
function required(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) throw unavailable;
  return value;
}
export type EffectContext = {
  owner: string;
  role: ImpactRole;
  level: number;
  sources: ReadonlyMap<string, SourceFields>;
  read: Input;
  measures: readonly Measure[];
  tags: readonly string[];
  standard: boolean;
};

// Only an explicit benchmark gets to supply a constant. A missing or conflicting
// source aborts this one role, never another role or the rest of the table.
export class Context {
  readonly result: Impact = { terms: [], modifiers: [], base: 0 };
  private readonly axes = new Map<RatingAxis, number>();
  readonly owner: string;
  readonly fields: SourceFields;
  readonly data: EffectContext;
  use?: Use;
  wait?: number;
  constructor(data: EffectContext) {
    this.data = data;
    this.owner = data.owner;
    const fields = data.sources.get(data.owner);
    if (!fields) throw unavailable;
    this.fields = fields;
    for (const m of data.measures) {
      const old = this.axes.get(m.axis);
      if (
        old === undefined ||
        (lowerIsBetter(m.axis) ? m.value < old : m.value > old)
      )
        this.axes.set(m.axis, m.value);
    }
  }
  has(axis: RatingAxis) {
    return this.axes.has(axis);
  }
  // m resolves a reviewed measure (including conditional overrides).
  m(axis: RatingAxis) {
    return required(this.axes.get(axis));
  }
  // n reads a source field or an expression in the selected snapshot.
  n(expr: Expr) {
    return required(evaluate(expr, this.data.read)?.value);
  }
  // A different field may legitimately be used by an earlier snapshot.
  field(name: string) {
    return this.fields.has(name);
  }
  tag(name: string) {
    return this.data.tags.includes(name);
  }
  private row(
    items: ImpactRow[],
    key: ImpactKey,
    value: number,
    args: number[],
  ) {
    if (required(value) < 0) throw unavailable;
    for (const arg of args) required(arg);
    items.push({ key, value, ...(args.length ? { args } : {}) });
  }
  add(key: ImpactKey, value: number, ...args: number[]) {
    this.row(this.result.terms, key, value, args);
    this.result.base += value;
  }
  factor(key: ImpactKey, value: number, ...args: number[]) {
    this.row(this.result.modifiers, key, value, args);
  }
  // Extra targets count only when the effect itself applies to them.
  area(
    size: Expr,
    weight = 0.45,
    share = 1,
    key: "team" | "path" | "chain" = "team",
  ) {
    const r = this.n(size);
    if (r <= 0 || share < 0 || share > 1) throw unavailable;
    this.factor(
      key,
      coverageFactor(key === "path" ? "line" : "circle", r, share, weight),
      r,
    );
  }
  // For control that lands together with damage, reuse the reviewed trajectory.
  // A different event (e.g. an anchor or a secondary splash) has its own profile.
  aim(profile: Delivery = deliveries[this.owner]) {
    if (!profile) throw unavailable;
    const d = delivery(this.owner, profile, this.data.read);
    if (!d) throw unavailable;
    const f = deliveryFactors(d);
    if (f.coverage > 1) {
      const key =
        d.shape === "global"
          ? "global"
          : d.shape === "limited"
            ? "extra"
            : d.shape === "line"
              ? "path"
              : d.shape === "chain"
                ? "chain"
                : "team";
      this.factor(
        key,
        f.coverage,
        ...(key === "global" ? [] : [d.size ?? 2 * d.share]),
      );
    }
    this.result.aim = {
      kind: d.aim,
      predict: d.predict,
      hold: d.hold,
      value: f.ease,
    };
  }
  finish() {
    const { role, owner, read, sources, level } = this.data;
    if (!this.result.terms.length) throw unavailable;
    if (role !== "growth") {
      const [time, mana, tWeight, mWeight] = IMPACT_SCALES[role];
      const souvenir = souvenirs.has(owner);
      const usage = resources(
        owner,
        read,
        this.fields,
        sources,
        level,
        this.wait,
        souvenir
          ? { souvenir, interval: B.farmTime / B.kills, recovery: "trigger" }
          : this.use,
      );
      if (souvenir) this.factor("souvenir", 0.8);
      if (!usage) return "resources" as const;
      const manaFactor = costFactor(usage.mana, mana, mWeight);
      this.result.resource = {
        ...usage,
        cooldownFactor: costFactor(usage.interval, time, tWeight),
        manaFactor: usage.usesHealth ? Math.min(1, manaFactor) : manaFactor,
      };
    }
    return this.result;
  }
}

export const everyAttack: Use = {
  interval: B.attackTime,
  recovery: "attack",
  mana: 0,
  cost: "passive",
};
export const everySpell: Use = {
  interval: B.window,
  recovery: "trigger",
  mana: 0,
  cost: "passive",
};
export const constant: Use = {
  interval: 0,
  recovery: "continuous",
  mana: 0,
  cost: "passive",
};

const souvenirs = new Set([
  "ringmaster_funhouse_mirror",
  "ringmaster_summon_unicycle",
  "ringmaster_strongman_tonic",
  "ringmaster_whoopee_cushion",
]);
