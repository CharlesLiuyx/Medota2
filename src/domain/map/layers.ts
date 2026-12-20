export const MAP_LAYERS = {
  ancient: { label: "遗迹", color: "#f7dc95", symbol: "◆" },
  tower: { label: "防御塔", color: "#d1dce8", symbol: "▣" },
  barracks: { label: "兵营", color: "#a2b8cd", symbol: "▤" },
  camp: { label: "野怪营地", color: "#e8b878", symbol: "●" },
  boss: { label: "肉山与魔方", color: "#ed8a78", symbol: "◆" },
  rune: { label: "神符", color: "#9bcaff", symbol: "♦" },
  shop: { label: "商店", color: "#f1cd72", symbol: "▰" },
  fountain: { label: "泉水", color: "#8ccfe8", symbol: "✦" },
  wisdom: { label: "智慧圣坛", color: "#c7a4eb", symbol: "✦" },
  outpost: { label: "前哨", color: "#bdb4ed", symbol: "◉" },
  watcher: { label: "监视者", color: "#bdb4ed", symbol: "◉" },
  gate: { label: "双生之门", color: "#a9dfec", symbol: "◎" },
  lotus: { label: "莲花池", color: "#e4b7e2", symbol: "✦" },
  tree: { label: "树木", color: "#77a98a", symbol: "■" },
  other: { label: "其他实体", color: "#8494a5", symbol: "·" },
} as const;
export type MapLayer = keyof typeof MAP_LAYERS;
