import { PickupDisplay } from "@/components/order/takeout-status";
import { isDemo, loadMenu, now, publicRpc } from "@/lib/server/rpc";
export const dynamic = "force-dynamic";
export default async function Page() {
  const [menu, d] = await Promise.all([loadMenu(), publicRpc<{ ready: number[]; cooking: number[] }>("get_pickup_display", { p_now: isDemo() ? now().toISOString() : undefined })]);
  return <PickupDisplay initial={d} shop={menu.settings.shop_name} />;
}
