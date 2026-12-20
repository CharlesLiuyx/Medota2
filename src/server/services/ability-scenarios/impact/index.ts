import { Context, unavailable, type EffectContext, type Rules } from "./common";
import type { ImpactRole } from "@/domain/ability-purpose/impact";
import { growth } from "./growth";
import { intel } from "./intel";
import { forces } from "./forces";
import { mobility } from "./mobility";
import { protect } from "./protect";
import { empower } from "./empower";
import { disable } from "./disable";
export const impactRules: Record<ImpactRole, Rules> = {
  growth,
  intel,
  forces,
  mobility,
  protect,
  empower,
  disable,
};

export function roleImpact(data: EffectContext) {
  const rules = impactRules[data.role];
  if (!rules || !Object.hasOwn(rules, data.owner)) return "effect" as const;
  try {
    const c = new Context(data);
    rules[data.owner](c);
    return c.finish();
  } catch (error) {
    if (error === unavailable) return "effect" as const;
    throw error;
  }
}
