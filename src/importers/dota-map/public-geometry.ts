import { z } from "zod";
import { mapGeometrySchema, type MapPackage } from "@/domain/map/schema";

const xy = z.object({ x: z.number().finite(), y: z.number().finite() });
const handle = z.tuple([z.number(), z.number()]);
const paths = z.object({
  nodes: z.array(xy.extend({ in: handle, out: handle })).min(2),
  radius: z.array(z.number().positive()),
  types: z.array(z.number().int()),
});
const inputSchema = z.object({
  path_corner: z.array(
    xy.extend({ name: z.string().min(1), next: z.string() }),
  ),
  npc_dota_spawner: z.array(
    xy.extend({
      team: z.enum(["good", "bad"]),
      lane: z.enum(["top", "mid", "bot"]),
      first: z.string().min(1),
    }),
  ),
  dota_movespeed_modifier_path: z.array(paths),
  lane_creep_movespeed_path: z.array(paths).default([]),
  trigger_shop: z.array(z.object({ points: z.array(xy).min(3) })),
  trigger_boss_attackable: z.array(z.object({ points: z.array(xy).min(3) })),
  trigger_no_wards: z.array(z.object({ points: z.array(xy).min(3) })),
});
export function publicGeometry(raw: unknown) {
  const input = inputSchema.parse(raw);
  const corners = new Map(input.path_corner.map((c) => [c.name, c]));
  if (corners.size !== input.path_corner.length)
    throw Error("Duplicate lane corner");
  const lanes: MapPackage["lanePaths"] = input.npc_dota_spawner.map((s) => {
    const visited = new Set<string>();
    const vertices = [{ x: s.x, y: s.y }];
    let name = s.first;
    while (name) {
      if (visited.has(name)) throw Error("Cyclic lane path");
      visited.add(name);
      const c = corners.get(name);
      if (!c) throw Error("Unknown lane corner: " + name);
      vertices.push({ x: c.x, y: c.y });
      // The two Radiant side lanes end with self-referencing final nodes.
      if (c.next === name) break;
      name = c.next;
    }
    return {
      id: "npc_dota_spawner_" + s.team + "_" + s.lane,
      team: s.team === "good" ? "radiant" : "dire",
      lane: s.lane,
      vertices,
    };
  });
  if (lanes.length !== 6 || new Set(lanes.map((l) => l.id)).size !== 6)
    throw Error("Incomplete lane paths");
  const regions = (
    [
      ["shop", "trigger_shop"],
      ["boss", "trigger_boss_attackable"],
      ["noWard", "trigger_no_wards"],
    ] as const
  ).flatMap(([kind, k]) => input[k].map((r) => ({ kind, vertices: r.points })));
  const curves = (
    [
      ["current", "dota_movespeed_modifier_path"],
      ["creep", "lane_creep_movespeed_path"],
    ] as const
  ).flatMap(([kind, k]) =>
    input[k].map((curve) => {
      if (
        curve.nodes.length !== curve.radius.length ||
        curve.types.length !== curve.nodes.length
      )
        throw Error("Invalid speed path");
      return {
        kind,
        nodes: curve.nodes,
        radius: curve.radius,
        types: curve.types,
      };
    }),
  );
  return { lanes, geometry: mapGeometrySchema.parse({ regions, curves }) };
}
