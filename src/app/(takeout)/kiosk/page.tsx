import { KioskApp, KioskSetup } from "@/components/order/takeout-app";
import { isKiosk } from "@/lib/server/kiosk";
import { isDemo, loadMenu, now } from "@/lib/server/rpc";
export default async function Page() {
  if (!(await isKiosk())) return <KioskSetup />;
  return <KioskApp menu={await loadMenu()} fixedNow={isDemo() && process.env.DEMO_NOW ? now().getTime() : undefined} />;
}
