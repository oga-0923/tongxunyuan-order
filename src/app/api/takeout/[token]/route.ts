import { handle } from "@/lib/server/http";
import { publicRpc, RpcError } from "@/lib/server/rpc";
export const GET = (_: Request, { params }: { params: Promise<{ token: string }> }) => handle(async () => {
  const d = await publicRpc("get_takeout_status", { p_token: (await params).token });
  if (!d) throw new RpcError("NOT_FOUND");
  return d;
});
