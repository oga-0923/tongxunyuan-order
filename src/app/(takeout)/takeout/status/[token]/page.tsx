import { notFound } from "next/navigation";
import { TakeoutStatus, type TakeoutStatusData } from "@/components/order/takeout-status";
import { publicRpc } from "@/lib/server/rpc";
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await publicRpc<TakeoutStatusData | null>("get_takeout_status", { p_token: token });
  if (!d) notFound();
  return <TakeoutStatus token={token} initial={d} />;
}
