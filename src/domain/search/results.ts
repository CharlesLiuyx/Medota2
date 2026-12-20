export const searchKinds = {
  heroes: "英雄",
  abilities: "技能",
  items: "物品",
  units: "单位",
  attributes: "属性",
} as const;
export type SearchKind = keyof typeof searchKinds;
export interface SearchHit {
  kind: SearchKind;
  id: string;
  name: string;
  detail: string;
}
export interface SearchResults {
  assetDatasetVersionId: string;
  release: string;
  hits: SearchHit[];
  missing: SearchKind[];
}
