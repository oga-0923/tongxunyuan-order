import { redirect } from "next/navigation";
import { TableHistory, type SessionOrders } from "@/components/order/table-app";
import { publicRpc, RpcError } from "@/lib/server/rpc";

export default async function HistoryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await publicRpc<SessionOrders>("get_session_orders", { p_token: token }).catch((e) => { if (e instanceof RpcError && e.code === "SESSION_CLOSED") return null; throw e; });
  if (!data) redirect(`/t/${token}`);
  return <TableHistory token={token} initial={data} />;
}
