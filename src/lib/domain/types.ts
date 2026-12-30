export type Presence = "contains" | "may_contain" | "unknown" | "not_contains";
export type Verification = "estimated" | "confirmed";
export type Text = Record<string, string>;
export type RawTag = { tag: string; presence: Presence; verification: Verification };
export type RawLink = { id: string; presence: Presence; verification: Verification };
export type Settings = {
  shop_name: string; address: string; phone: string; open_time: string; close_time: string; last_order_time: string; closed_weekdays: number[];
  slot_minutes: number; min_lead_minutes: number; show_image_notice: boolean; retention_days: number; takeout_enabled: boolean;
};
export type RawItem = {
  id: string; category_id: string; price: number; unit: "portion" | "piece"; min_qty: number; pieces_per_portion: number | null;
  is_signature: boolean; is_active: boolean; is_sold_out: boolean; takeout_allowed: boolean; takeout_notice: "spill" | "half_egg" | null;
  image_path: string | null; sort: number; t: Record<string, { name: string; catchphrase: string; description: string }>;
  ingredients: RawLink[]; tags: RawTag[]; modifiers: { code: string; group: string | null }[];
};
export type RawMenu = {
  settings: Settings; closures: string[]; categories: string[]; items: RawItem[];
  ingredients: Record<string, { names: Text; tags: RawTag[] }>;
};
/** 判定後のタグ。「不明」は may_contain に寄せてあるので、画面側で危険度を下げる余地はない */
export type ItemTag = { tag: string; presence: "contains" | "may_contain"; verification: Verification };
export type MenuItem = Omit<RawItem, "ingredients" | "tags"> & {
  tags: ItemTag[]; estimated: boolean; image: string; isPhoto: boolean;
  ingredients: { id: string; names: Text; presence: Presence; verification: Verification }[];
};
export type Menu = { settings: Settings; closures: string[]; categories: string[]; items: MenuItem[] };
export type Conflict = { code: string; tags: { tag: string; presence: "contains" | "may_contain" }[] };
export type Restriction = { code: string; note?: string };
export type CartLine = { key: string; item_id: string; qty: number; modifiers: string[]; note: string };
export type OrderLine = { id: string; item_id: string; names: Text; unit_price: number; qty: number; note: string; modifiers: string[]; conflicts: Conflict[] };
export type OrderStatus = "new" | "cooking" | "ready" | "served" | "cancelled";
