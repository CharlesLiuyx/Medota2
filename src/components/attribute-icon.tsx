import {
  Activity,
  ArrowDownToLine,
  ArrowRightToLine,
  ArrowUpRight,
  BicepsFlexed,
  Brain,
  CircleOff,
  Clock,
  Coins,
  Crosshair,
  Diamond,
  Droplet,
  Droplets,
  Expand,
  Feather,
  Flame,
  Footprints,
  Gauge,
  Gem,
  Heart,
  HeartPulse,
  Hourglass,
  Layers,
  Moon,
  MousePointerClick,
  Move,
  MoveHorizontal,
  Orbit,
  Percent,
  Plus,
  Radar,
  RotateCcw,
  RotateCw,
  Shield,
  ShieldCheck,
  ShieldHalf,
  ShieldPlus,
  ShieldX,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sword,
  Swords,
  Target,
  Timer,
  TimerReset,
  TrendingUp,
  Users,
  WandSparkles,
  Wind,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";

/** UI vocabulary keyed by canonical identity; never guess from localized labels. */
const icons: Record<string, LucideIcon> = {
  armor: Shield,
  strength: BicepsFlexed,
  agility: Feather,
  intelligence: Brain,
  health: Heart,
  "health-regen": HeartPulse,
  mana: Droplet,
  "mana-regen": Droplets,
  "magic-resistance": ShieldHalf,
  "attack-damage": Sword,
  "attack-speed": Gauge,
  "attack-interval": Timer,
  "attack-range": MoveHorizontal,
  "attack-point": ArrowRightToLine,
  "attack-backswing": RotateCcw,
  "projectile-speed": Zap,
  "movement-speed": Footprints,
  "turn-rate": RotateCw,
  "day-vision": Sun,
  "night-vision": Moon,
  cooldown: TimerReset,
  "mana-cost": Droplet,
  "cast-range": Radar,
  "cast-point": WandSparkles,
  "cast-backswing": RotateCcw,
  "channel-time": Hourglass,
  "gold-bounty": Coins,
  "experience-bounty": TrendingUp,
  level: Layers,
  "all-attributes": Gem,
  evasion: Wind,
  lifesteal: Heart,
  "spell-lifesteal": HeartPulse,
  "status-resistance": ShieldCheck,
  "slow-resistance": Wind,
  "spell-amplification": Sparkles,
  "cooldown-reduction": Clock,
  "critical-chance": Percent,
  "critical-multiplier": Swords,
  "damage-block": ShieldPlus,
  "health-cost": Heart,
  charges: Layers,
  "charge-restore-time": Timer,
  duration: Hourglass,
  damage: Swords,
  "mana-cost-reduction": Droplet,
  "aoe-bonus": Expand,
  "healing-amplification": HeartPulse,
  "restoration-amplification": Plus,
  "debuff-amplification": ShieldX,
  "primary-attribute": Diamond,
  "item-cost": Coins,
  "dispel-type": CircleOff,
  "damage-type": Flame,
  "spell-immunity": ShieldCheck,
  "target-team": Users,
  "target-type": Target,
  "target-flags": Crosshair,
  "ability-behavior": MousePointerClick,
  "attack-capability": Swords,
  "movement-capability": Move,
  "attack-damage-type": Sword,
  "armor-type": Shield,
};

// Presentation only. These groups do not determine which modifiers apply.
export function abilityMetric(field: string) {
  const key = field.toLowerCase().replace(/_tooltip$/u, "");
  if (key === "abilitycooldown" || /(?:^|_)cooldown(?:_time)?$/u.test(key))
    return "cooldown";

  // Cast/attack range and vision do not describe the affected area.
  if (/(?:^|_)(?:vision|hull|render|tree_destroy)_radius$/u.test(key)) return;
  if (
    key === "range" ||
    /(?:^|_)(?:aoe|area|area_of_effect|radius(?:_base)?)$/u.test(key) ||
    /(?:^|_)(?:damage|effect|stun|aura|blast|aftershock|tentacle)_range$/u.test(
      key,
    )
  )
    return "area";

  if (
    /(?:^|_)(?:incoming|outgoing|reduce|block|absorb|reflect_pct|does)_damage$/u.test(
      key,
    )
  )
    return;
  if (
    key === "abilitydamage" ||
    /(?:^|_)(?:dps|damage|splash_pct|cleave_pct|crit_bonus)$/u.test(key) ||
    /(?:^|_)damage_(?:per_(?:second|sec|tick|hit|stack|mana_pct)|min|max|hero|creep|pct|additional_percent_health|flat|initial|buildings|for_range)$/u.test(
      key,
    )
  )
    return "damage";
}

export function attributeIcon(id: string): LucideIcon {
  if (id.startsWith("ability~")) {
    const metric = abilityMetric(id.split("~")[2] ?? "");
    if (metric) return metric === "area" ? Target : icons[metric];
  }
  return icons[id] ?? SlidersHorizontal;
}

// Calculation keys belong to the hero projection, not the attribute catalog.
const calculatedIds: Record<string, string> = {
  damageMin: "attack-damage",
  damageMax: "attack-damage",
  baseAttackTime: "attack-interval",
  maxHealthRegen: "health-regen",
  spellAmplification: "spell-amplification",
  castRangeBonus: "cast-range",
  castRangePercent: "cast-range",
  spellAreaBonus: "aoe-bonus",
  spellArea: "aoe-bonus",
  goldPerMinute: "gold-bounty",
  onHitMagicDamage: "damage",
  incomingDamage: "damage",
  outgoingDamage: "damage",
};
const calculatedIcons: Record<string, LucideIcon> = {
  knockbackResistance: Orbit,
  castSpeed: Activity,
  outgoingDamage: ArrowUpRight,
  incomingDamage: ArrowDownToLine,
};
const calculationIcons: Record<string, LucideIcon> = {
  ...Object.fromEntries(
    Object.entries(icons).map(([id, Icon]) => [
      id.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      Icon,
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(calculatedIds).map(([stat, id]) => [stat, icons[id]]),
  ),
  ...calculatedIcons,
};
export function CalculatedAttributeIcon({
  stat,
  ...props
}: LucideProps & { stat: string }) {
  const Icon = calculationIcons[stat] ?? SlidersHorizontal;
  return <Icon {...props} />;
}
