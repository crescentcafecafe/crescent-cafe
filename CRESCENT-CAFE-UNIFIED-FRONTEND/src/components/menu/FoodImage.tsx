import { SafeImage } from "@/components/ui/SafeImage";
import type { MenuItem } from "@/lib/types";

/**
 * The item's own photo, or a plain tile with its first letter when it has none.
 * We never guess a photo from the item's name: a sandwich must not show a burger.
 */
export function FoodImage({ item, width = 480, height = 360, sizes, priority }: { item: Pick<MenuItem, "name" | "image_url">; width?: number; height?: number; sizes?: string; priority?: boolean }) {
  if (item.image_url) return <SafeImage src={item.image_url} alt={item.name} width={width} height={height} sizes={sizes} priority={priority} />;
  const initial = item.name.trim().charAt(0).toUpperCase() || "•";
  return <span className="food-placeholder" role="img" aria-label={`${item.name}, no photo yet`}><span aria-hidden="true">{initial}</span></span>;
}
