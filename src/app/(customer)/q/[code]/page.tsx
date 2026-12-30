import { redirect } from "next/navigation";
import { TableBrowse, TableClosed } from "@/components/order/table-app";
import { loadMenu, publicRpc } from "@/lib/server/rpc";

// 印刷した QR の入口。卓が開いていれば、その回だけ有効なトークンへ送る。開く前はメニューの閲覧だけできる
export default async function QrEntry({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [r, menu] = await Promise.all([publicRpc<{ table_no: number; token: string | null } | null>("resolve_table_code", { p_code: code }), loadMenu()]);
  if (r?.token) redirect(`/t/${r.token}`);
  return r ? <TableBrowse menu={menu} code={code} tableNo={r.table_no} /> : <TableClosed shop={menu.settings.shop_name} />;
}
