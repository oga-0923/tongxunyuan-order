import type { Conflict, ItemTag, Presence, RawItem, RawMenu } from "./types";

export const ALLERGENS = ["gluten", "crustacean", "mollusc", "fish", "egg", "milk", "peanut", "tree_nut", "sesame", "soy", "celery", "mustard", "sulfite", "mango", "buckwheat"] as const;
export const DIET_TAGS = ["pork", "beef", "chicken", "lard", "alcohol", "animal_broth", "allium", "spicy"] as const;

const MEAT = ["pork", "beef", "chicken", "lard", "animal_broth"];
const SEA = ["fish", "crustacean", "mollusc"];
/** 制限ごとに、1つでも該当したら引っかかるタグ。ラードは豚由来なので豚肉NGに必ず含める */
export const DIET_FILTERS: Record<string, readonly string[]> = {
  halal: [...MEAT, "alcohol"], // 店はハラール屠畜を確認できないため、肉類はすべて対象
  no_pork: ["pork", "lard"],
  no_beef: ["beef"],
  no_alcohol: ["alcohol"],
  no_shellfish: ["crustacean", "mollusc"],
  buddhist: [...MEAT, ...SEA, "egg", "milk", "allium", "alcohol"],
  vegetarian: [...MEAT, ...SEA],
  vegan: [...MEAT, ...SEA, "egg", "milk"],
};
export const isRestrictionCode = (c: string) => c === "other" || c in DIET_FILTERS || (c.startsWith("a:") && (ALLERGENS as readonly string[]).includes(c.slice(2)));
export const tagsForRestriction = (code: string): readonly string[] => (code.startsWith("a:") ? [code.slice(2)] : DIET_FILTERS[code] ?? []);

const danger = (p: Presence) => (p === "contains" ? 2 : p === "not_contains" ? 0 : 1); // unknown も「可能性あり」扱い

/** 品目のタグを材料から集計する。複数の材料に同じタグがあれば、最も危険な状態を採用する */
export function aggregateTags(item: Pick<RawItem, "ingredients" | "tags">, ingredients: RawMenu["ingredients"]): { tags: ItemTag[]; estimated: boolean } {
  const found = new Map<string, { level: number; confirmed: boolean }>();
  let estimated = false;
  const add = (tag: string, level: number, confirmed: boolean) => {
    if (!level) return;
    const cur = found.get(tag);
    if (!cur || level > cur.level) found.set(tag, { level, confirmed });
    else if (level === cur.level) cur.confirmed &&= confirmed;
  };
  for (const link of item.ingredients) {
    if (link.verification === "estimated") estimated = true;
    if (!danger(link.presence)) continue;
    for (const t of ingredients[link.id]?.tags ?? []) {
      if (t.verification === "estimated") estimated = true;
      add(t.tag, Math.min(danger(link.presence), danger(t.presence)), link.verification === "confirmed" && t.verification === "confirmed");
    }
  }
  for (const t of item.tags) {
    if (t.verification === "estimated") estimated = true;
    add(t.tag, danger(t.presence), t.verification === "confirmed");
  }
  const order = [...ALLERGENS, ...DIET_TAGS] as string[];
  return {
    estimated,
    tags: [...found].map(([tag, v]) => ({ tag, presence: v.level === 2 ? "contains" as const : "may_contain" as const, verification: v.confirmed ? "confirmed" as const : "estimated" as const }))
      .sort((a, b) => order.indexOf(a.tag) - order.indexOf(b.tag)),
  };
}

export function findConflicts(tags: ItemTag[], restrictions: string[]): Conflict[] {
  return restrictions.flatMap((code) => {
    const watch = tagsForRestriction(code);
    const hit = tags.filter((t) => watch.includes(t.tag)).map(({ tag, presence }) => ({ tag, presence }));
    return hit.length ? [{ code, tags: hit }] : [];
  });
}
