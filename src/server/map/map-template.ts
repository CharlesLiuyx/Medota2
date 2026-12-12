import "server-only";
import { join } from "node:path";
import { z } from "zod";
import type { MapPackage, MapPoint } from "@/domain/map/schema";
import { checkedFile } from "@/importers/dota-map/files";
import { publicGeometry } from "@/importers/dota-map/public-geometry";

const xy = z.object({ x: z.number(), y: z.number() });
type XY = z.infer<typeof xy>;
const shopAreas = z.array(
  z.object({ shopType: z.string(), points: z.array(xy).min(3) }),
);
type Layout = {
  lanes: MapPackage["lanePaths"];
  shops: z.infer<typeof shopAreas>;
};

// Older projections retain shopType only in the pinned source alongside the map.
export async function templateLayout(
  root: string,
  map: MapPackage,
): Promise<Layout> {
  const { public_source: source, files } = map.provenance;
  const layout: Layout = { lanes: map.lanePaths, shops: [] };
  if (!source) return layout;
  for (const file of files) {
    if (!/(^|\/)data\/map\/mapdata_[^/]+\.json$/.test(file.path)) continue;
    const bytes = await checkedFile(
      join(root, "source"),
      file.path,
      files,
    ).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!bytes) continue;
    const raw = JSON.parse(bytes.toString("utf8"));
    if (raw.source !== `game files: maps/${source.map_sha1}.vpk`) continue;
    layout.shops = shopAreas.safeParse(raw.data?.trigger_shop).data ?? [];
    if (!layout.lanes.length && raw.data?.path_corner) {
      try {
        layout.lanes = publicGeometry(raw.data).lanes;
      } catch {
        /* Incomplete geometry cannot determine the marker angle. */
      }
    }
    break;
  }
  return layout;
}

function contains(p: XY, polygon: XY[]) {
  let inside = false;
  let a = polygon[polygon.length - 1];
  for (const b of polygon) {
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)
    )
      inside = !inside;
    a = b;
  }
  return inside;
}

// Use the current paths for artwork orientation only. Never infer gameplay lane assignments.
function angle(p: MapPoint, lanes: Layout["lanes"]) {
  const { mapunitname: unit, subType: type } = p.properties;
  if (unit) {
    const match =
      /^npc_dota_(?:good|bad)guys_(tower[1-4]|(?:melee|range)_rax)(?:_(top|mid|bot))?$/.exec(
        unit,
      );
    if (!match || match[1].startsWith("tower") !== (p.kind === "tower")) return;
    if (match[1] === "tower4") return 45;
    return match[2] ? (match[2] === "mid" ? 45 : 90) : undefined;
  }
  if (p.kind === "tower" && type === "tower4") return 45;
  if (!(p.kind === "tower" ? /^tower[1-3]$/ : /^(melee|range)$/).test(type))
    return;
  const distances = { mid: Infinity, top: Infinity, bot: Infinity };
  for (const { lane, vertices } of lanes) {
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1],
        b = vertices[i],
        dx = b.x - a.x,
        dy = b.y - a.y;
      if (!dx && !dy) continue;
      const t = Math.min(
        1,
        Math.max(
          0,
          ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy),
        ),
      );
      distances[lane] = Math.min(
        distances[lane],
        Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy),
      );
    }
  }
  if (!Object.values(distances).every(Number.isFinite)) return;
  const side = Math.min(distances.top, distances.bot);
  if (distances.mid !== side) return distances.mid < side ? 45 : 90;
}

const fixed = new Map([
  ["ancient:npc_dota_fort", "minimap_ancient"],
  ["other:npc_dota_filler", "minimap_miscbuilding"],
  ["outpost:npc_dota_watch_tower", "minimap_miscbuilding"],
  ["watcher:npc_dota_lantern", "minimap_watcher"],
  ["gate:npc_dota_unit_twin_gate", "minimap_underlord_portal"],
  ["lotus:npc_dota_lotus_pool", "minimap_lotuspool"],
  ["fountain:ent_dota_fountain", "hud_fountain"],
  ["rune:dota_item_rune_spawner_bounty", "minimap_rune_bounty"],
  ["rune:dota_item_rune_spawner_powerup", "minimap_rune_unknown"],
  ["boss:npc_dota_roshan_spawner", "minimap_roshancamp"],
  ["boss:npc_dota_miniboss_spawner", "minimap_tormentor"],
]);
export function templateKey(p: MapPoint, layout: Layout) {
  const role = p.kind + ":" + p.sourceClass;
  const props = p.properties;
  switch (role) {
    case "camp:npc_dota_neutral_spawner": {
      const tier = props.neutralType ?? props.neutraltype;
      if (/^[0-3]$/.test(tier))
        return [
          "minimap_creepcamp",
          "minimap_creepcamp_mid",
          "minimap_creepcamp_big",
          "minimap_creepcamp_ancient",
        ][Number(tier)];
      return;
    }
    case "boss:info_player_start_dota": {
      const name = props.targetname?.replace(/^\[PR#\]/, "");
      if (/^roshan_location_\d+$/.test(name)) return "minimap_roshancamp";
      if (/^miniboss_location_\d+$/.test(name)) return "minimap_tormentor";
      return;
    }
    case "other:npc_dota_building":
      return props.mapunitname?.endsWith("_fillers")
        ? "minimap_miscbuilding"
        : undefined;
    case "tower:npc_dota_tower":
    case "barracks:npc_dota_barracks": {
      const degrees = angle(p, layout.lanes);
      if (degrees)
        return (
          (p.kind === "tower" ? "minimap_tower" : "minimap_racks") + degrees
        );
      return;
    }
    case "shop:ent_dota_shop": {
      const types = new Set(
        layout.shops
          .filter((s) => contains(p, s.points))
          .map((s) => s.shopType),
      );
      const type =
        props.shoptype ??
        props.shopType ??
        (types.size === 1 ? [...types][0] : undefined);
      return type === "0"
        ? "minimap_shop"
        : type === "2"
          ? "minimap_secretshop"
          : undefined;
    }
    default:
      return fixed.get(role);
  }
}
