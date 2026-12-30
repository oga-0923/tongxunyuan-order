import { handle, readJson } from "@/lib/server/http";
import { publicRpc, RpcError } from "@/lib/server/rpc";
export const POST = (req: Request, { params }: { params: Promise<{ token: string }> }) => handle(async () => {
  const { kind } = await readJson<{ kind: string }>(req);
  if (kind !== "staff" && kind !== "bill") throw new RpcError("BAD_REQUEST");
  return publicRpc("create_service_call", { p_token: (await params).token, p_kind: kind });
});
