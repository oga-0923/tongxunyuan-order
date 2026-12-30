import { PGlite } from "@electric-sql/pglite";
import * as calls from "@/app/api/t/[token]/calls/route";
import * as orders from "@/app/api/t/[token]/orders/route";
import * as display from "@/app/api/display/route";
import * as menu from "@/app/api/menu/route";
import * as q from "@/app/api/q/[code]/route";
import * as kiosk from "@/app/api/staff/kiosk/route";
import * as rpcRoute from "@/app/api/staff/rpc/route";
import * as session from "@/app/api/staff/session/route";
import * as status from "@/app/api/takeout/[token]/route";
import * as takeout from "@/app/api/takeout/route";
import { findConflicts } from "@/lib/domain/dietary";
import { taipei } from "@/lib/domain/hours";
import type { SaleItem, SaleOrder } from "@/lib/domain/insights";
import type { Menu, Restriction } from "@/lib/domain/types";
import { handle } from "@/lib/server/http";
import { applyLocalSql } from "@/lib/local-rpc";
import seed from "../../supabase/seed.sql?raw";
import stub from "../../supabase/local-stub.sql?raw";
import { makeSales } from "./sample";
import { env, isStaff, loadMenu, now, ownerRpc, publicRpc, RpcError, staffRpc } from "./shim/rpc";

const migrations = import.meta.glob<string>("../../supabase/migrations/*.sql", { query: "?raw", import: "default", eager: true });

type Handler = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>;
type Route = Partial<Record<"GET" | "POST", unknown>>;
/** 写真だけはサーバー用の画像処理が使えないため、選んだ画像をそのまま見せる */
const photo: Route = { POST: (req: Request) => handle(async () => {
  if (!(await isStaff())) throw new RpcError("UNAUTHORIZED");
  const id = new URL(req.url).searchParams.get("item") ?? "", name = `${id}-${Date.now()}.webp`;
  env.photos.set(name, URL.createObjectURL(await req.blob()));
  await staffRpc("staff_update_item", { p_id: id, p_patch: { image_path: name } });
  return { image_path: name };
}) };
const ROUTES: [RegExp, Route, name?: string][] = [
  [/^\/api\/menu$/, menu], [/^\/api\/display$/, display], [/^\/api\/q\/([^/]+)$/, q, "code"],
  [/^\/api\/t\/([^/]+)\/orders$/, orders, "token"], [/^\/api\/t\/([^/]+)\/calls$/, calls, "token"],
  [/^\/api\/takeout$/, takeout], [/^\/api\/takeout\/([^/]+)$/, status, "token"],
  [/^\/api\/staff\/rpc$/, rpcRoute], [/^\/api\/staff\/session$/, session], [/^\/api\/staff\/kiosk$/, kiosk], [/^\/api\/staff\/photo$/, photo],
];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => { try { f(); } catch { listeners.delete(f); } });
/** 本番の Realtime の代わり。変更があったことだけを知らせ、各画面が取り直す */
export const listen = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export async function shopFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(path, "https://demo.invalid");
  for (const [re, route, name] of ROUTES) {
    const m = re.exec(url.pathname);
    if (!m) continue;
    const method = init.method === "POST" ? "POST" as const : "GET" as const, fn = route[method] as Handler | undefined;
    if (!fn) break;
    const req = new Request(url, { method, headers: init.headers, body: init.body });
    const isRead = method === "GET" || /"fn":"(staff_board|staff_report|staff_checklist|checklist_data)"/.test(String(init.body ?? ""));
    const res = await fn(req, { params: Promise.resolve((name ? { [name]: m[1] } : {}) as never) });
    if (!isRead && res.ok) changed();
    return res;
  }
  return Response.json({ error: "NOT_FOUND" }, { status: 404 });
}
async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await shopFetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) throw new RpcError(d.error, d.detail);
  return d;
}

export async function openShop() {
  const db = new PGlite();
  await applyLocalSql(db, stub, Object.keys(migrations).sort().map((k) => migrations[k]), seed);
  env.db = db; env.photos.clear();
  await db.exec("create schema sample"); // 見本の売上の印。本番には無い
  const sales = makeSales(await loadMenu(), new Date());
  await db.query("insert into table_sessions(id,table_no,opened_at,ended_at) select (x->>'session')::uuid,(x->>'table')::int,(x->>'at')::timestamptz,(x->>'at')::timestamptz from jsonb_array_elements($1::jsonb) x where x->>'type'='dine_in'", [JSON.stringify(sales.orders)]);
  await db.query(`insert into orders(id,order_type,source,session_id,table_no,pickup_no,client_request_id,business_date,status,payment_status,customer_name,total,created_at,updated_at)
    select (x->>'id')::uuid,(x->>'type')::order_type,case x->>'type' when 'dine_in' then 'table' else 'kiosk' end,(x->>'session')::uuid,(x->>'table')::int,(x->>'pickup')::int,(x->>'id')::uuid,(x->>'date')::date,'served','paid',
      case x->>'type' when 'takeout' then '見本' end,(x->>'total')::int,(x->>'at')::timestamptz,(x->>'at')::timestamptz from jsonb_array_elements($1::jsonb) x`, [JSON.stringify(sales.orders)]);
  await db.query("insert into order_items(order_id,item_id,names,unit_price,qty) select (x->>'order')::uuid,x->>'item','{}',(x->>'price')::int,(x->>'qty')::int from jsonb_array_elements($1::jsonb) x", [JSON.stringify(sales.lines)]);
  changed();
}
export const setClock = (ms: number | null) => { env.clock = ms; };
export const clock = () => env.clock ?? undefined;

export type Table = { no: number; code: string; opened_at: string | null; total: number };
export const loadTables = async () => (await ownerRpc<{ tables: Table[] }>("staff_board")).tables;
export const owner = async (fn: string, args: Record<string, unknown> = {}) => { const r = await ownerRpc(fn, args); changed(); return r; };

const line = (item_id: string, qty: number, modifiers: string[] = []) => ({ item_id, qty, modifiers, note: "" });
async function payload(items: ReturnType<typeof line>[], codes: string[] = [], locale = "zh-TW") {
  const m = await loadMenu(), restrictions: Restriction[] = codes.map((code) => ({ code }));
  const acknowledged = items.filter((i) => findConflicts(m.items.find((x) => x.id === i.item_id)?.tags ?? [], codes).length).map((i) => i.item_id);
  return { request_id: crypto.randomUUID(), items, restrictions, acknowledged, locale };
}
export async function sampleOrder(no: number, codes: string[] = []) {
  let t = (await loadTables()).find((x) => x.no === no)!;
  if (!t.opened_at) { await owner("staff_open_table", { p_no: no }); t = (await loadTables()).find((x) => x.no === no)!; }
  const { token } = await publicRpc<{ token: string }>("resolve_table_code", { p_code: t.code });
  const sets = codes.length ? [[line("guabao", 1), line("shuijiao", 10)]] : [[line("rouzao_l", 2), line("fishball", 1), line("ludan", 2)], [line("dapao", 1), line("blacktea", 1)], [line("kongrou", 1), line("gongwan", 1)]];
  await post(`/api/t/${token}/orders`, await payload(sets[Math.floor(Math.random() * sets.length)], codes, codes.length ? "en" : "zh-TW"));
}
export async function sampleTakeout() {
  await post("/api/takeout", { ...(await payload([line("rouzao_s", 2), line("tofu", 1)])), source: "phone", name: "王小姐（見本）", phone: `09${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, mode: "asap", at: null, bag: true, utensils: false });
}
export async function sampleCall(no: number) {
  const t = (await loadTables()).find((x) => x.no === no)!, r = await publicRpc<{ token: string | null }>("resolve_table_code", { p_code: t.code });
  if (!r.token) throw new RpcError("SESSION_CLOSED");
  await post(`/api/t/${r.token}/calls`, { kind: "bill" });
}

export async function sales(days: number): Promise<{ orders: SaleOrder[]; items: SaleItem[]; from: string; to: string }> {
  const to = taipei(now()).date, from = taipei(new Date(now().getTime() - (days - 1) * 86400_000)).date;
  const o = await env.db!.query<SaleOrder>(`select business_date::text as date, extract(hour from created_at at time zone 'Asia/Taipei')::int as hour, extract(dow from business_date)::int as weekday, total, order_type::text as type
    from orders where status<>'cancelled' and business_date between $1 and $2`, [from, to]);
  const i = await env.db!.query<SaleItem>(`select i.item_id, (sum(i.qty)::float / m.min_qty)::float as portions, sum(i.qty*i.unit_price)::int as amount from order_items i join orders o on o.id=i.order_id join menu_items m on m.id=i.item_id
    where o.status<>'cancelled' and o.business_date between $1 and $2 group by i.item_id, m.min_qty`, [from, to]);
  return { orders: o.rows, items: i.rows, from, to };
}
export type Shop = { fetch: typeof shopFetch; listen: typeof listen; rpc: typeof publicRpc; menu: () => Promise<Menu>; isStaff: typeof isStaff; clock: typeof clock };
export const shop: Shop = { fetch: shopFetch, listen, rpc: publicRpc, menu: loadMenu, isStaff, clock };
