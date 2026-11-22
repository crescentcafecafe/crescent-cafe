import Image, { type ImageProps } from "next/image";

/**
 * next/image for bundled assets (resized and lazy-loaded). Absolute URLs, such as menu photos
 * uploaded to storage, skip Next's optimizer, so no host allow-list is needed and the server is
 * never used as an image proxy; they still get lazy loading and fixed dimensions (no layout shift).
 */
export function SafeImage({ src, alt, ...rest }: Omit<ImageProps, "src" | "unoptimized"> & { src: string; width: number; height: number }) {
  const remote = /^(https?:)?\/\//i.test(src) || src.startsWith("data:");
  return <Image src={src} alt={alt} unoptimized={remote} {...rest} />;
}
