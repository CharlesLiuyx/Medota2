import { getImageProps, type ImageLoaderProps } from "next/image";

export default function valveAssetImageLoader({
  src,
  width,
}: ImageLoaderProps): string {
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}width=${width}`;
}

/** Match the candidates generated for a rendered CatalogImage on both sides. */
export function valveImageProps({
  src,
  sizes,
}: {
  src: string;
  sizes: string;
}) {
  return getImageProps({
    src,
    sizes,
    alt: "",
    fill: true,
    loader: valveAssetImageLoader,
  }).props;
}
