// 実際の Supabase で「注文 → 店員画面への通知」を確かめる。開発用プロジェクトで実行すること。
// 店員でログインして購読し、10番卓を開いて白飯を1つ注文し、通知を待ってから後片付けをする。
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, STAFF_EMAIL: email, STAFF_PASSWORD: password } = process.env;
if (!url || !anon || !key || !email || !password) throw new Error("Supabase の3つの値と STAFF_EMAIL / STAFF_PASSWORD が必要です");
const staff = createClient(url, anon), admin = createClient(url, key), guest = createClient(url, anon);
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
const { data: login, error } = await staff.auth.signInWithPassword({ email, password });
if (error) throw error;
await staff.realtime.setAuth(login.session.access_token);
// Supabase は権限のない購読者にも「401 の空の通知」を送る。中身(new / old)が1項目でも入っていたら漏えいとみなす
let guestEmpty = 0, guestLeak = 0, orderId = "", sessionId = "";
const got: string[] = [];
const listen = (c: typeof staff, f: (id: string, fields: number) => void) => new Promise<void>((ok, ng) => {
  c.channel(randomUUID()).on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (p) => f((p.new as { id?: string }).id ?? "", Object.keys(p.new).length + Object.keys(p.old).length)).subscribe((s) => { if (s === "SUBSCRIBED") ok(); if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") ng(new Error(s)); });
});
let code = 1;
try {
  await listen(staff, (id) => got.push(id));
  await listen(guest, (_, fields) => { if (fields) guestLeak++; else guestEmpty++; });
  must(await staff.rpc("staff_open_table", { p_no: 10 }));
  const s = must(await admin.from("table_sessions").select("id,token").eq("table_no", 10).is("ended_at", null).single());
  sessionId = s!.id;
  const at = Date.now();
  orderId = must(await admin.rpc("place_dine_in_order", { p_token: s!.token, p_request_id: randomUUID(), p_device: "check", p_items: [{ item_id: "rice", qty: 1 }], p_restrictions: [], p_locale: "ja", p_note: "" })).id;
  while (!got.includes(orderId) && Date.now() - at < 15_000) await new Promise((r) => setTimeout(r, 50));
  if (!got.includes(orderId)) throw new Error("15秒以内に通知が届きませんでした");
  const ms = Date.now() - at;
  await new Promise((r) => setTimeout(r, 1500));
  if (guestLeak) throw new Error("未ログインの接続に注文の内容が届いています。RLS を確認してください");
  console.log(`OK: 注文の送信から ${ms}ms で店員に届きました。未ログインには内容なし（空の通知 ${guestEmpty} 件）`);
  code = 0;
} catch (e) { console.error("NG:", (e as Error).message); } finally {
  if (orderId) await admin.from("orders").delete().eq("id", orderId);
  if (sessionId) await admin.from("table_sessions").delete().eq("id", sessionId);
}
process.exit(code);
