import { TableApp, TableClosed } from "@/components/order/table-app";
import { loadMenu, publicRpc } from "@/lib/server/rpc";

export default async function TablePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [session, menu] = await Promise.all([publicRpc<{ table_no: number } | null>("get_table_session", { p_token: token }), loadMenu()]);
  return session ? <TableApp menu={menu} token={token} tableNo={session.table_no} /> : <TableClosed shop={menu.settings.shop_name} />;
}
