import { ResourceCache } from "@/lib/resource-cache";
import { recolorHeightPixels } from "@/domain/map/height-palette";
interface Raster {
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  width: number;
  height: number;
  changed: number;
}
const rasters = new ResourceCache<Raster>({
  entries: 8,
  bytes: 48 * 1024 * 1024,
  sizeOf: (raster) => raster.width * raster.height * 4,
});
/** URL contains the checked map revision; the palette has an independent implementation version. */
export function loadMapRaster(
  url: string,
  heightPalette?: string,
  priority: "auto" | "low" = "auto",
  base64?: string,
) {
  return rasters.get(JSON.stringify([url, heightPalette]), async () => {
    // A decoded <img> can still defer a second full WebP decode to drawImage.
    // Materialize pixels asynchronously before the map's next animation frame.
    if (!base64 && !heightPalette && typeof createImageBitmap === "function") {
      const response = await fetch(url, {
        priority,
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error("Map raster failed");
      const blob = await response.blob();
      const image = await createImageBitmap(blob).catch(() => null);
      if (image)
        return { image, width: image.width, height: image.height, changed: 0 };
    }
    return new Promise<Raster>((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = priority;
      const timeout = setTimeout(
        () => reject(new Error("Map raster timed out")),
        20_000,
      );
      image.onerror = () => {
        if (image.src.startsWith("data:")) {
          image.src = url;
          return;
        }
        clearTimeout(timeout);
        reject(new Error("Map raster failed"));
      };
      image.onload = async () => {
        if (image.decode) await image.decode().catch(() => {});
        clearTimeout(timeout);
        try {
          let rendered: Raster["image"] = image,
            changed = 0;
          if (heightPalette) {
            const tile = document.createElement("canvas");
            tile.width = image.naturalWidth;
            tile.height = image.naturalHeight;
            // This small palette conversion immediately reads all pixels.
            // Avoid synchronising the GPU with the first map paint.
            const context = tile.getContext("2d", { willReadFrequently: true });
            if (context) {
              context.drawImage(image, 0, 0);
              const pixels = context.getImageData(
                0,
                0,
                tile.width,
                tile.height,
              );
              changed = recolorHeightPixels(pixels.data);
              context.putImageData(pixels, 0, 0);
              rendered = tile;
            }
          }
          resolve({
            image: rendered,
            width: image.naturalWidth,
            height: image.naturalHeight,
            changed,
          });
        } catch (error) {
          reject(error);
        }
      };
      image.src = base64 ? `data:image/webp;base64,${base64}` : url;
    });
  });
}
