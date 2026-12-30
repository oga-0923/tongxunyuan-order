import { aggregateTags } from "./dietary";
import type { Menu, RawMenu } from "./types";

export function buildMenu(raw: RawMenu, imageUrl: (path: string) => string): Menu {
  return {
    settings: raw.settings, closures: raw.closures, categories: raw.categories,
    items: raw.items.map(({ ingredients, tags, ...m }) => ({
      ...m, ...aggregateTags({ ingredients, tags }, raw.ingredients),
      isPhoto: !!m.image_path, image: m.image_path ? imageUrl(m.image_path) : `/placeholders/${m.id}.svg`,
      ingredients: ingredients.filter((l) => l.presence !== "not_contains").map((l) => ({ ...l, names: raw.ingredients[l.id]?.names ?? {} })),
    })),
  };
}
