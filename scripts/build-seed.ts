// supabase/seed/*.ts から supabase/seed.sql を生成する。既存の行は上書きしない（店主の確認結果を守るため）。
import { writeFileSync } from "node:fs";
import { CATEGORIES, ITEMS, MODIFIERS } from "../supabase/seed/menu";
import { INGREDIENTS, TAGS } from "../supabase/seed/ingredients";
import { CHECKLIST } from "../supabase/seed/checklist";

const q = (v: unknown): string =>
  v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const out: string[] = ["-- 自動生成: npm run seed:build。直接編集しないこと"];
const insert = (table: string, cols: string, rows: unknown[][]) =>
  out.push(`insert into ${table}(${cols}) values\n${rows.map((r) => `(${r.map(q).join(",")})`).join(",\n")}\non conflict do nothing;`);
const parse = (s: string) => s.split(" ").filter(Boolean).map((x) => ({ code: x.replace("?", ""), presence: x.endsWith("?") ? "may_contain" : "contains" }));

export function buildSeed() {
  out.length = 1;
  insert("store_settings", "id,shop_name,address,phone", [[1, "瞳薰緣美食坊", "台南市永康區南台街42-1號", "0935-365-986"]]);
  insert("dining_tables", "no", Array.from({ length: 10 }, (_, i) => [i + 1]));
  insert("categories", "id,sort", CATEGORIES.map((c, i) => [c, i]));
  const tags = [...TAGS.allergen.map((c) => [c, "allergen"]), ...TAGS.diet.map((c) => [c, "diet"])];
  insert("dietary_tags", "code,kind,sort", tags.map(([c, k], i) => [c, k, i]));
  const known = new Set(tags.map((t) => t[0]));
  const ing = Object.entries(INGREDIENTS);
  insert("ingredients", "id", ing.map(([id]) => [id]));
  insert("ingredient_translations", "ingredient_id,locale,name", ing.flatMap(([id, [zh, en, ja]]) => [[id, "zh-TW", zh], [id, "en", en], [id, "ja", ja]]));
  insert("ingredient_tags", "ingredient_id,tag_code,presence", ing.flatMap(([id, r]) => parse(r[3]).map((t) => {
    if (!known.has(t.code)) throw new Error(`unknown tag ${t.code}`);
    return [id, t.code, t.presence];
  })));
  insert("modifiers", "code,exclusive_group,sort", MODIFIERS.map(([c, g], i) => [c, g, i]));
  insert("menu_items", "id,category_id,price,unit,min_qty,pieces_per_portion,is_signature,takeout_notice,sort",
    ITEMS.map((m, i) => [m.id, m.cat, m.price, m.piece ? "piece" : "portion", m.min ?? 1, m.pieces, !!m.star, m.notice, i]));
  insert("menu_item_translations", "item_id,locale,name,catchphrase,description",
    ITEMS.flatMap((m) => [[m.id, "zh-TW", ...m.zh], [m.id, "en", ...m.en], [m.id, "ja", ...m.ja]]));
  insert("menu_item_ingredients", "item_id,ingredient_id,presence,sort", ITEMS.flatMap((m) => parse(m.ing).map((x, i) => {
    if (!INGREDIENTS[x.code]) throw new Error(`unknown ingredient ${x.code}`);
    return [m.id, x.code, x.presence, i];
  })));
  insert("menu_item_modifiers", "item_id,modifier_code", ITEMS.flatMap((m) => (m.mods ?? "").split(" ").filter(Boolean).map((c) => [m.id, c])));
  insert("checklist_questions", "code,group_no,sort,effects", CHECKLIST.map((c, i) => [c.code, c.group, i, JSON.stringify(c.effects)]));
  return out.join("\n\n") + "\n";
}
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), buildSeed());
console.log(`seed.sql: ${ITEMS.length} items, ${CHECKLIST.length} questions`);
