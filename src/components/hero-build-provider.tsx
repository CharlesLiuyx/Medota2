"use client";

import {
  createContext,
  useEffect,
  useContext,
  useState,
  useMemo,
  useCallback,
  type ReactNode,
} from "react";
import { BoundsClient } from "./value-bounds-client";
import { usePageResource } from "./use-page-resource";
import { useDeferredResource } from "./deferred-resource";
import { type BuildDraft, restoreDraft } from "@/domain/hero-build-draft";
import { supportsInventory } from "@/domain/attribute-rules";
import type {
  HeroUpgrades,
  UpgradeChoices,
} from "@/presentation/ability-upgrades";
import { useTranslations } from "@/i18n/provider";
import { type HeroTalent } from "@/domain/hero-build";

import {
  emptyInventory,
  INVENTORY_ADAPTER_VERSION,
  updateInventory,
  projectInventory,
  type InventoryAction,
  type InventoryCatalog,
  type HeroInventory,
} from "@/domain/hero-inventory";

import {
  normalizeAbilityBuild,
  updateAbilityBuild,
  type HeroAbilityBuildState,
  type HeroAbilityBuildAction,
  type HeroAbilityRule,
} from "@/domain/hero-abilities";
import { heroAbilityRules } from "@/presentation/ability-levels";
import { projectHeroAbilityStats } from "@/presentation/hero-ability-stats";
import type { TooltipAbility } from "@/presentation/dota";
import { ResourceCache } from "@/lib/resource-cache";
import type { HeroStatusCatalog } from "@/domain/hero-status-catalog";
const statusCatalogs = new ResourceCache<HeroStatusCatalog>({
  entries: 2,
  bytes: 20 * 1024 * 1024,
});
const noAbilities: readonly TooltipAbility[] = [];

interface HeroBuildContextValue {
  bounds: BoundsClient | null;
  attackType: string;
  sourceCommit: string | null;
  abilities: readonly TooltipAbility[];
  build: HeroAbilityBuildState;
  talents: readonly HeroTalent[];
  dispatch: (action: HeroAbilityBuildAction) => void;
  abilityProjection: ReturnType<typeof projectHeroAbilityStats>;
  initialSources: import("@/domain/hero-inventory").InventoryStatSource[];
  statStages: Array<{
    source: import("@/domain/hero-inventory").InventoryStatSource | null;
    modifiers: import("@/domain/hero-build").HeroStatModifier[];
  }>;
  inventory: HeroInventory;
  inventoryCatalog: InventoryCatalog | null;
  inventoryPending: boolean;
  inventoryFailure: ReactNode;
  itemImageVersion: string | null;
  inventoryProjection: ReturnType<typeof projectInventory> | null;
  inventoryDispatch: (action: InventoryAction) => void;
  reset: () => void;
  draftKey: string;
  readDraft: (raw: string) => BuildDraft | null;
  applyDraft: (draft: BuildDraft) => void;
  draftModifiers: (
    draft: BuildDraft,
  ) => import("@/domain/hero-build").HeroStatModifier[];
  resetVersion: number;
  abilityImageVersion: string | null;
  statusCatalogLoading: boolean;
  statusCatalogError: boolean;
  statusCatalogLoaded: boolean;
  loadStatusCatalog: () => Promise<void>;
}
const HeroBuildContext = createContext<HeroBuildContextValue | null>(null);

const HeroAbilityBuildContext = createContext<{
  build: Pick<HeroAbilityBuildState, "abilityLevels" | "selectedTalents">;
  rules: readonly HeroAbilityRule[];
  dispatch: (action: HeroAbilityBuildAction) => void;
  appliedStats: string[];
  selectedTalents: string[];
  talents: readonly HeroTalent[];
  upgrades: { scepter: boolean; shard: boolean };
  choices: UpgradeChoices;
  choose: (kind: keyof HeroUpgrades, id: string) => void;
  resetVersion: number;
} | null>(null);

type InventoryRequest = Promise<{
  url?: string;
  catalogJson: string | null;
  imageVersion: string | null;
}>;

interface InventoryResponse {
  dataset: string;
  primary: string;
  revision: string;
  catalog: InventoryCatalog;
}
/** The page keys this boundary by hero and Catalog; locale changes retain choices. */
export function HeroBuildProvider({
  talents,
  abilities = noAbilities,
  sourceCommit = null,
  children,
  inventoryRequest,
  catalogVersion = null,
  heroSlug = "",
  abilityImageVersion = null,
  attackType = "melee",
}: {
  talents: readonly HeroTalent[];
  abilities?: readonly TooltipAbility[];
  sourceCommit?: string | null;
  children: ReactNode;
  inventoryRequest?: InventoryRequest;
  catalogVersion?: string | null;
  heroSlug?: string;
  abilityImageVersion?: string | null;
  attackType?: string;
}) {
  const source = usePageResource(inventoryRequest);
  // A language-only navigation can switch transport while retaining the
  // same hero. Keep the verified document catalog when the revision matches.
  const [initial] = useState(source);
  const inventoryJson =
    source?.catalogJson ??
    (source?.url && initial?.url === source.url ? initial.catalogJson : null);
  const url = source?.url ?? "";
  const inline = useMemo<InventoryCatalog | null>(
    () => (inventoryJson ? JSON.parse(inventoryJson) : null),
    [inventoryJson],
  );
  const seed = useMemo(() => {
    if (!url || !inline || !catalogVersion) return;
    const params = new URLSearchParams(url.split("?")[1]);
    return {
      dataset: catalogVersion,
      primary: params.get("primary") ?? "",
      revision: params.get("v") ?? "",
      catalog: inline,
    };
  }, [url, inline, catalogVersion]);
  const matches = useCallback(
    (data: InventoryResponse, href: string) => {
      const params = new URL(href, window.location.origin).searchParams;
      return (
        data.dataset === catalogVersion &&
        data.dataset === params.get("dataset") &&
        data.primary === params.get("primary") &&
        data.revision === params.get("v") &&
        data.catalog?.source?.commit === sourceCommit &&
        data.catalog.source.adapterVersion === INVENTORY_ADAPTER_VERSION &&
        data.catalog.supported &&
        Array.isArray(data.catalog.items)
      );
    },
    [catalogVersion, sourceCommit],
  );
  const { result, feedback, failed } = useDeferredResource<InventoryResponse>(
    url,
    url && !inline ? "foreground" : null,
    matches,
    seed,
  );
  const inventoryFailure = failed ? feedback : null;
  const inventoryPending = Boolean(
    inventoryRequest &&
    (!source || (url && !inline && !result)) &&
    sourceCommit &&
    supportsInventory(sourceCommit),
  );
  const itemImageVersion = source?.imageVersion ?? null;
  const baseInventoryCatalog = inline ?? result?.data.catalog ?? null;
  const [statusCatalog, setStatusCatalog] = useState<HeroStatusCatalog | null>(
    null,
  );
  const [statusCatalogLoading, setStatusCatalogLoading] = useState(false);
  const [statusCatalogError, setStatusCatalogError] = useState(false);
  const loadStatusCatalog = useCallback(async () => {
    if (!catalogVersion || !sourceCommit) {
      setStatusCatalogError(true);
      return;
    }
    setStatusCatalogLoading(true);
    setStatusCatalogError(false);
    try {
      const result = await statusCatalogs.get(
        `${catalogVersion}:${sourceCommit}`,
        async () => {
          const response = await fetch(
            `/api/catalog/hero-statuses?dataset=${encodeURIComponent(catalogVersion)}`,
          );
          if (!response.ok) throw new Error("Status catalog unavailable");
          const data: HeroStatusCatalog = await response.json();
          if (
            data.dataset !== catalogVersion ||
            data.sourceCommit !== sourceCommit ||
            !Array.isArray(data.statuses)
          )
            throw new Error("Status catalog identity mismatch");
          return data;
        },
      );
      setStatusCatalog(result);
    } catch {
      setStatusCatalogError(true);
    } finally {
      setStatusCatalogLoading(false);
    }
  }, [catalogVersion, sourceCommit]);
  const inventoryCatalog = useMemo(
    () =>
      baseInventoryCatalog
        ? {
            ...baseInventoryCatalog,
            statuses: [
              ...baseInventoryCatalog.statuses,
              ...(statusCatalog?.statuses ?? []).filter(
                (s) =>
                  !s.selfScepter ||
                  abilities.some(
                    (a) => a.internal_name === s.sourceAbility?.id,
                  ),
              ),
            ],
          }
        : null,
    [baseInventoryCatalog, statusCatalog, abilities],
  );
  const rules = useMemo(() => heroAbilityRules(abilities), [abilities]);
  const bounds = useMemo(
    () =>
      inventoryCatalog &&
      statusCatalog &&
      inventoryCatalog.source.commit === sourceCommit
        ? new BoundsClient({
            catalog: inventoryCatalog,
            attackType,
            rules,
            abilities,
            talents,
          })
        : null,
    [
      inventoryCatalog,
      statusCatalog,
      sourceCommit,
      attackType,
      rules,
      abilities,
      talents,
    ],
  );
  useEffect(() => () => bounds?.close(), [bounds]);
  const initialBuild = useMemo(
    () =>
      normalizeAbilityBuild(
        { level: 1, selectedTalents: [], abilityLevels: {} },
        talents,
        rules,
      ),
    [talents, rules],
  );
  const [state, setState] = useState<HeroAbilityBuildState>(initialBuild);
  const [inventory, setInventory] = useState(emptyInventory);
  const [choices, setChoices] = useState<UpgradeChoices>({});
  const choose = useCallback((kind: keyof HeroUpgrades, id: string) => {
    setChoices((previous) => ({ ...previous, [kind]: id }));
  }, []);
  const [resetVersion, setResetVersion] = useState(0);
  const build = useMemo(
    () => normalizeAbilityBuild(state, talents, rules),
    [state, talents, rules],
  );
  const inventoryProjection = useMemo(
    () =>
      inventoryCatalog
        ? projectInventory(inventory, inventoryCatalog, attackType)
        : null,
    [inventory, inventoryCatalog, attackType],
  );
  const dispatch = useCallback(
    (action: HeroAbilityBuildAction) =>
      setState((previous) =>
        updateAbilityBuild(previous, action, talents, rules),
      ),
    [talents, rules],
  );
  const inventoryDispatch = useCallback(
    (action: InventoryAction) => {
      if (inventoryCatalog)
        setInventory((previous) =>
          updateInventory(previous, action, inventoryCatalog),
        );
    },
    [inventoryCatalog],
  );
  const reset = useCallback(() => {
    setState(initialBuild);
    setInventory(emptyInventory());
    setChoices({});
    setResetVersion((version) => version + 1);
  }, [initialBuild]);
  const scepter = inventoryProjection?.upgrades.scepter ?? false;
  const shard = inventoryProjection?.upgrades.shard ?? false;
  const { abilityLevels, selectedTalents } = build;
  const skillBuild = useMemo(
    () => ({ abilityLevels, selectedTalents }),
    [abilityLevels, selectedTalents],
  );
  const abilityProjection = useMemo(
    () =>
      projectHeroAbilityStats(
        abilities,
        rules,
        skillBuild,
        { scepter, shard },
        sourceCommit,
      ),
    [abilities, rules, skillBuild, scepter, shard, sourceCommit],
  );
  const statStages = useMemo(() => {
    const upgrades = { scepter: false, shard: false };
    const itemModifiers: import("@/domain/hero-build").HeroStatModifier[] = [];
    const abilityModifiers = () =>
      projectHeroAbilityStats(
        abilities,
        rules,
        skillBuild,
        upgrades,
        sourceCommit,
      );
    const initialAbilities = abilityModifiers();
    const stages: HeroBuildContextValue["statStages"] = [
      { source: null, modifiers: initialAbilities.modifiers },
    ];
    let appliedAbilityModifiers = stages[0].modifiers;
    for (const source of inventoryProjection?.sources ?? []) {
      itemModifiers.push(...source.modifiers);
      if (source.upgrade && !upgrades[source.upgrade]) {
        upgrades[source.upgrade] = true;
        appliedAbilityModifiers = abilityModifiers().modifiers;
      }
      stages.push({
        source,
        modifiers: [...itemModifiers, ...appliedAbilityModifiers],
      });
    }
    return { stages, initialSources: initialAbilities.sources };
  }, [abilities, rules, skillBuild, sourceCommit, inventoryProjection]);
  const draftKey = [
    "medota2:build:v1",
    catalogVersion,
    sourceCommit,
    heroSlug,
    inventoryCatalog?.source.adapterVersion ?? INVENTORY_ADAPTER_VERSION,
  ].join(":");
  const readDraft = useCallback(
    (raw: string) =>
      inventoryCatalog
        ? restoreDraft(raw, draftKey, inventoryCatalog, talents, rules)
        : null,
    [draftKey, inventoryCatalog, talents, rules],
  );
  const applyDraft = useCallback((draft: BuildDraft) => {
    setState(draft.build);
    setInventory(draft.inventory);
    setChoices({});
    setResetVersion((n) => n + 1);
  }, []);
  const draftModifiers = useCallback(
    (draft: BuildDraft) => {
      if (!inventoryCatalog) return [];
      const projected = projectInventory(
        draft.inventory,
        inventoryCatalog,
        attackType,
      );
      return [
        ...projected.modifiers,
        ...projectHeroAbilityStats(
          abilities,
          rules,
          draft.build,
          projected.upgrades,
          sourceCommit,
        ).modifiers,
      ];
    },
    [inventoryCatalog, attackType, abilities, rules, sourceCommit],
  );
  const value = useMemo(
    () => ({
      bounds,
      attackType,
      sourceCommit,
      abilities,
      draftKey,
      readDraft,
      applyDraft,
      draftModifiers,
      build,
      talents,
      dispatch,
      inventory,
      inventoryCatalog,
      inventoryPending,
      inventoryFailure,
      abilityImageVersion,
      statusCatalogLoading,
      statusCatalogError,
      statusCatalogLoaded: statusCatalog !== null,
      loadStatusCatalog,
      itemImageVersion,
      inventoryProjection,
      abilityProjection,
      statStages: statStages.stages,
      initialSources: statStages.initialSources,
      inventoryDispatch,
      reset,
      resetVersion,
    }),
    [
      bounds,
      attackType,
      sourceCommit,
      abilities,
      draftKey,
      readDraft,
      applyDraft,
      draftModifiers,
      build,
      talents,
      dispatch,
      inventory,
      inventoryCatalog,
      inventoryPending,
      inventoryFailure,
      abilityImageVersion,
      statusCatalogLoading,
      statusCatalogError,
      statusCatalog,
      loadStatusCatalog,
      itemImageVersion,
      inventoryProjection,
      abilityProjection,
      statStages,
      inventoryDispatch,
      reset,
      resetVersion,
    ],
  );
  const abilityValue = useMemo(
    () => ({
      build: skillBuild,
      rules,
      dispatch,
      appliedStats: abilityProjection.applied,
      selectedTalents: skillBuild.selectedTalents,
      talents,
      upgrades: { scepter, shard },
      choices,
      choose,
      resetVersion,
    }),
    [
      skillBuild,
      rules,
      dispatch,
      abilityProjection.applied,
      talents,
      scepter,
      shard,
      choices,
      choose,
      resetVersion,
    ],
  );
  return (
    <HeroBuildContext.Provider value={value}>
      <HeroAbilityBuildContext.Provider value={abilityValue}>
        {children}
      </HeroAbilityBuildContext.Provider>
    </HeroBuildContext.Provider>
  );
}

export const useHeroBuild = () => useContext(HeroBuildContext);

export const useHeroAbilityBuild = () => useContext(HeroAbilityBuildContext);

export function HeroUpgradeChoice({
  kind,
  options,
}: {
  kind: keyof HeroUpgrades;
  options: Record<string, string[]>;
}) {
  const hero = useHeroAbilityBuild();
  const t = useTranslations();
  if (!hero) return null;
  return (
    <label className="flex min-w-0 basis-full items-center gap-2 py-1 text-xs">
      {kind === "scepter" ? t("神杖升级") : t("魔晶升级")}
      <select
        className="min-w-0 max-w-full flex-1 rounded border border-white/15 bg-[#101c27] p-1"
        data-upgrade-choice={kind}
        value={hero.choices[kind] ?? ""}
        onChange={(event) => hero.choose(kind, event.target.value)}
      >
        <option value="">{t("选择一组效果预览")}</option>
        {Object.entries(options).map(([id, names]) => (
          <option key={id} value={id}>
            {names.join(" · ")}
          </option>
        ))}
      </select>
    </label>
  );
}
