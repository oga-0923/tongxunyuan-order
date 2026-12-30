import { handle, readJson } from "@/lib/server/http";
import { isKiosk } from "@/lib/server/kiosk";
import { prepareOrder, type OrderBody } from "@/lib/server/orders";
import { isDemo, now, publicRpc, RpcError } from "@/lib/server/rpc";

type Body = OrderBody & { source: "kiosk" | "phone"; name: string; phone?: string; mode: "asap" | "scheduled"; at: string | null; bag: boolean; utensils: boolean };
export const POST = (req: Request) => handle(async () => {
  const b = await readJson<Body>(req);
  if (b.source === "kiosk" && !(await isKiosk())) throw new RpcError("FORBIDDEN");
  if (b.at && Number.isNaN(Date.parse(b.at))) throw new RpcError("INVALID_PICKUP_TIME");
  const o = await prepareOrder(b);
  return publicRpc("place_takeout_order", { p_source: b.source, p_request_id: b.request_id, p_name: String(b.name ?? ""), p_phone: String(b.phone ?? ""), p_mode: String(b.mode), p_at: b.at,
    p_bag: b.bag === true, p_utensils: b.utensils === true, p_items: o.items, p_restrictions: o.restrictions, p_locale: o.locale, p_note: o.note, p_now: isDemo() ? now().toISOString() : undefined });
});
