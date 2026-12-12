import sharp from "sharp";
import { gunzipSync } from "node:zlib";
import { parseGridNav, terrainPixels } from "./terrain";
import type { MapPackage } from "@/domain/map/schema";
import { sha256 } from "./files";

export const publicHeightPath = "community/height.u16";
export const publicNavPath = "community/navigation.gnv";
const width = 640,
  height = 656,
  step = 32,
  x = -10240,
  y = -10752;
// Sloppy's north-first PNG stores samples at the southwest grid nodes.
// Decode the missing marker before subtracting the offset. Keep PNG
// quantization separate from the native VHCG decoder and its cell seams.
export function publicHeights(raw: Buffer) {
  if (raw.length !== width * height * 2)
    throw Error("Invalid public height buffer");
  return {
    cell: step,
    samples: 2,
    origin: { x, y },
    width,
    height,
    heightAt(px: number, py: number) {
      const col = Math.round((px - x) / step),
        row = Math.round((py - y) / step);
      if (row < 0 || col < 0 || col >= width || row >= height) return null;
      const v = raw.readUInt16LE(((height - 1 - row) * width + col) * 2);
      return v === 0 ? null : v - 1024;
    },
  };
}
export function publicNavigation(bytes: Buffer) {
  const raw = gunzipSync(bytes, { maxOutputLength: 1024 * 1024 });
  const nav = parseGridNav(raw);
  if (
    nav.cell !== 64 ||
    nav.width !== 320 ||
    nav.height !== 328 ||
    nav.bounds.minX !== x ||
    nav.bounds.minY !== y
  )
    throw Error("Unsupported public navigation frame");
  return raw;
}
export async function decodeHeight(bytes: Buffer) {
  const png = sharp(bytes, { limitInputPixels: width * height });
  const meta = await png.metadata();
  if (
    meta.format !== "png" ||
    meta.width !== width ||
    meta.height !== height ||
    meta.channels !== 1 ||
    meta.depth !== "ushort"
  )
    throw Error("Expected 640x656 16-bit height PNG");
  const data = await png
    .toColourspace("grey16")
    .raw({ depth: "ushort" })
    .toBuffer();
  publicHeights(data);
  return data;
}
export async function renderTerrain(
  map: MapPackage,
  navBytes: Buffer,
  heightBytes: Buffer,
) {
  if (map.provenance.native_source)
    throw Error("Native map cannot use public terrain");
  const nav = parseGridNav(navBytes);
  const grid = publicHeights(heightBytes);
  const pixels = terrainPixels(nav, {
    ...grid,
    heightAt: (x, y) => grid.heightAt(x - step / 2, y - step / 2),
  });
  const { minX, minY, maxX, maxY } = nav.bounds;
  const sampleBounds = {
    minX: minX - step / 2,
    minY: minY - step / 2,
    maxX: maxX - step / 2,
    maxY: maxY - step / 2,
  };
  const files = new Map<string, Buffer>();
  for (const [id, raw, w, h] of [
    ["navigation", pixels.navigation, nav.width, nav.height],
    ["height", pixels.elevation, pixels.width, pixels.rows],
  ] as const) {
    const file = `${id}.webp` as const;
    const image = await sharp(raw, {
      raw: { width: w, height: h, channels: 4 },
    })
      .webp({ lossless: true })
      .toBuffer();
    files.set(file, image);
    map.rasterLayers.push({
      id,
      file,
      sha256: sha256(image),
      bounds: id === "height" ? sampleBounds : nav.bounds,
      width: w,
      height: h,
      label: id === "height" ? "地面高度" : "导航栅格",
      note:
        id === "height"
          ? "公开高度图，32 单位采样，整数高度，未经引擎验证。"
          : "公开导航栅格，64 单位采样，未计入动态阻挡。",
    });
  }
  map.coverage.elevation = true;
  return files;
}
