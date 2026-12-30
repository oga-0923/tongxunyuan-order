import { TakeoutApp } from "@/components/order/takeout-app";
import { isDemo, loadMenu, now } from "@/lib/server/rpc";
export const dynamic = "force-dynamic";
export default async function Page() { return <TakeoutApp menu={await loadMenu()} fixedNow={isDemo() && process.env.DEMO_NOW ? now().getTime() : undefined} />; }
