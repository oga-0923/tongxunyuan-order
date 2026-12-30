import { handle } from "@/lib/server/http";
import { loadMenu } from "@/lib/server/rpc";
export const dynamic = "force-dynamic";
export const GET = () => handle(loadMenu);
