import "server-only";
import { findConflicts, isRestrictionCode } from "@/lib/domain/dietary";
import type { CartLine, Restriction } from "@/lib/domain/types";
import { loadMenu, RpcError } from "./rpc";

export type OrderBody = {
  request_id: string; items: Omit<CartLine, "key">[]; restrictions: Restriction[]; acknowledged: string[]; locale: string; note?: string;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 注文内容をサーバー側のメニューで再判定する。端末から届いた価格や判定結果は使わない */
export async function prepareOrder(b: OrderBody) {
  if (!UUID.test(b.request_id ?? "") || !Array.isArray(b.items) || !Array.isArray(b.restrictions)) throw new RpcError("BAD_REQUEST");
  if (b.items.some((l) => !l || typeof l.item_id !== "string" || !Number.isInteger(l.qty))) throw new RpcError("BAD_REQUEST");
  const restrictions = b.restrictions.filter((r) => r && typeof r.code === "string" && isRestrictionCode(r.code)).map((r) => ({ code: r.code, note: String(r.note ?? "").slice(0, 200) }));
  // 申告を黙って捨てると安全上の事故になるため、不明なコードがあれば注文ごと拒否する
  if (restrictions.length !== b.restrictions.length) throw new RpcError("BAD_REQUEST");
  const menu = await loadMenu();
  const items = b.items.map((l) => {
    const tags = menu.items.find((m) => m.id === l.item_id)?.tags ?? [];
    return {
      item_id: l.item_id, qty: l.qty, note: String(l.note ?? "").slice(0, 200),
      modifiers: Array.isArray(l.modifiers) ? l.modifiers.map(String).slice(0, 20) : [],
      tags, conflicts: findConflicts(tags, restrictions.map((r) => r.code)),
    };
  });
  const ack = new Set(Array.isArray(b.acknowledged) ? b.acknowledged : []);
  const missing = items.filter((i) => i.conflicts.length && !ack.has(i.item_id)).map((i) => i.item_id);
  if (missing.length) throw new RpcError("NEEDS_ACK", missing.join(","));
  return { items, restrictions, locale: ["zh-TW", "en", "ja"].includes(b.locale) ? b.locale : "zh-TW", note: String(b.note ?? "").slice(0, 300) };
}
