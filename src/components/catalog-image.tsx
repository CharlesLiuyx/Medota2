"use client";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  isViewportAssetReady,
  rememberViewportAsset,
  requestThumbnail,
} from "@/browser/viewport-assets";
import valveAssetImageLoader from "./valve-asset-image-loader";

const subscribe = () => () => {};
const browser = () => false;
const server = () => true;

interface Props {
  src: string;
  sizes: string;
  alt: string;
  large: boolean;
  defer?: boolean;
  className: string;
  onError: () => void;
}

export function CatalogImage(props: Props) {
  return <Thumbnail key={props.src} {...props} />;
}

function Thumbnail({
  src,
  sizes,
  alt,
  large,
  className,
  onError,
  defer,
}: Props) {
  const initial = useSyncExternalStore(subscribe, browser, server);
  // Keep the first portraits discoverable during HTML parsing. A long tail
  // would occupy every connection before the first click can load its code.
  const [display, setDisplay] = useState(
    () =>
      large ||
      (initial
        ? !defer
        : typeof IntersectionObserver === "undefined" ||
          isViewportAssetReady(src, sizes)),
  );
  const target = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (
      !display &&
      target.current &&
      typeof IntersectionObserver !== "undefined"
    )
      return requestThumbnail(target.current, { src, sizes }, () =>
        setDisplay(true),
      );
  }, [display, src, sizes]);
  const image = (
    <Image
      loader={valveAssetImageLoader}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      fetchPriority={large ? "auto" : "low"}
      loading={large || isViewportAssetReady(src, sizes) ? "eager" : "lazy"}
      decoding="sync"
      onLoad={(event) =>
        rememberViewportAsset({ src, sizes }, event.currentTarget)
      }
      className={className}
      onError={onError}
    />
  );
  if (display || (!initial && typeof IntersectionObserver === "undefined"))
    return image;
  return (
    <>
      <span
        ref={target}
        className="absolute inset-0"
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
      />
      {initial && <noscript>{image}</noscript>}
    </>
  );
}
