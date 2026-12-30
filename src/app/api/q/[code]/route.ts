import { handle } from "@/lib/server/http";
import { publicRpc } from "@/lib/server/rpc";
// 受付前の画面が、卓の開始を待つために使う
export const GET = (_: Request, { params }: { params: Promise<{ code: string }> }) => handle(async () => {
  const r = await publicRpc<{ token: string | null } | null>("resolve_table_code", { p_code: (await params).code });
  return { token: r?.token ?? null };
});
