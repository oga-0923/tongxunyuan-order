import { handle } from "@/lib/server/http";
import { isDemo, now, publicRpc } from "@/lib/server/rpc";
export const dynamic = "force-dynamic";
export const GET = () => handle(() => publicRpc("get_pickup_display", { p_now: isDemo() ? now().toISOString() : undefined }));
