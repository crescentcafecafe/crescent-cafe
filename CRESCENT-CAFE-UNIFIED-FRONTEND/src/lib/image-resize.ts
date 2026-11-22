/**
 * Shrinks a photo in the browser before it is uploaded, so menu pictures are sharp but light.
 * A 4 MB phone photo becomes about 100 KB WebP at most 1000 px wide. If anything goes wrong we upload the original.
 */
export const MAX_SIDE = 1000;

/** Size that fits inside max x max and keeps the proportions. Never enlarges. */
export function fitWithin(width: number, height: number, max: number = MAX_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** 1536000 -> "1.5 MB", 90000 -> "88 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export type Resized = { file: File; before: number; after: number; changed: boolean };

export async function resizeForUpload(file: File, max: number = MAX_SIDE, quality = 0.82): Promise<Resized> {
  const same: Resized = { file, before: file.size, after: file.size, changed: false };
  try {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return same;
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
    if (!width) return same;
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d"); if (!ctx) return same;
    ctx.drawImage(bitmap, 0, 0, width, height); bitmap.close?.();
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return same; // keep the original if we did not make it smaller
    const out = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
    return { file: out, before: file.size, after: out.size, changed: true };
  } catch { return same; }
}
