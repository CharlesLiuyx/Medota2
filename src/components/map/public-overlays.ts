import type { MapViewData } from "@/domain/map/schema";
type XY = { x: number; y: number };
export function drawPublicOverlays(
  ctx: CanvasRenderingContext2D,
  geometry: NonNullable<MapViewData["geometry"]>,
  screen: (p: XY) => XY,
  regions: boolean,
  paths: boolean,
) {
  ctx.save();
  if (regions)
    for (const area of geometry.regions) {
      const color = { noWard: "#ec709a", shop: "#eab95a", boss: "#8d9dff" }[
        area.kind
      ];
      ctx.beginPath();
      area.vertices.forEach((v, i) => {
        const p = screen(v);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.lineWidth = 1.5;
      ctx.fillStyle = color + "32";
      ctx.strokeStyle = color;
      ctx.fill();
      ctx.stroke();
    }
  if (paths)
    for (const curve of geometry.curves) {
      ctx.beginPath();
      const first = screen(curve.nodes[0]);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < curve.nodes.length; i++) {
        const a = curve.nodes[i - 1],
          b = curve.nodes[i];
        const out = screen({ x: a.x + a.out[0], y: a.y + a.out[1] }),
          incoming = screen({ x: b.x + b.in[0], y: b.y + b.in[1] }),
          end = screen(b);
        ctx.bezierCurveTo(out.x, out.y, incoming.x, incoming.y, end.x, end.y);
      }
      ctx.setLineDash(curve.kind === "creep" ? [7, 4] : []);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = curve.kind === "creep" ? "#f0cc78" : "#62d9ed";
      ctx.stroke();
    }
  ctx.restore();
}
