import type { CartLine, MenuItem } from "./types";

export const MAX_QTY = 99;
export const itemQty = (lines: Pick<CartLine, "item_id" | "qty">[], id: string) => lines.filter((l) => l.item_id === id).reduce((n, l) => n + l.qty, 0);
export function belowMinimum(lines: Pick<CartLine, "item_id" | "qty">[], items: Pick<MenuItem, "id" | "min_qty">[]) {
  return items.flatMap((m) => {
    const qty = itemQty(lines, m.id);
    return qty > 0 && qty < m.min_qty ? [{ id: m.id, qty, min: m.min_qty }] : [];
  });
}
export const subtotal = (lines: Pick<CartLine, "item_id" | "qty">[], items: Pick<MenuItem, "id" | "price">[]) =>
  lines.reduce((n, l) => n + l.qty * (items.find((m) => m.id === l.item_id)?.price ?? 0), 0);
export const money = (n: number) => `NT$${n.toLocaleString("en-US")}`;
