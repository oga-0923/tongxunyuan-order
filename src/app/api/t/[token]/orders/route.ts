import { cookies } from "next/headers";
import { handle, readJson } from "@/lib/server/http";
import { prepareOrder, type OrderBody } from "@/lib/server/orders";
import { publicRpc } from "@/lib/server/rpc";

type C = { params: Promise<{ token: string }> };
export const GET = (_: Request, { params }: C) => handle(async () => publicRpc("get_session_orders", { p_token: (await params).token }));
export const POST = (req: Request, { params }: C) => handle(async () => {
  const body = await readJson<OrderBody>(req);
  const o = await prepareOrder(body);
  const jar = await cookies();
  let device = jar.get("device")?.value;
  if (!device) {
    device = crypto.randomUUID();
    jar.set("device", device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 86400 });
  }
  return publicRpc("place_dine_in_order", { p_token: (await params).token, p_request_id: body.request_id, p_device: device, p_items: o.items, p_restrictions: o.restrictions, p_locale: o.locale, p_note: o.note });
});
