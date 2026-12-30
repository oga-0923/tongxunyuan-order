import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildMenu } from "@/lib/domain/menu";
import { findConflicts } from "@/lib/domain/dietary";
import { pickupOptions } from "@/lib/domain/hours";
import type { RawMenu } from "@/lib/domain/types";
import { createLocalDb, LOCAL_STAFF_ID, localRpc } from "@/lib/local-db";

/* eslint-disable @typescript-eslint/no-explicit-any */
let db: PGlite;
const pub = (fn: string, a: Record<string, unknown> = {}) => localRpc(db, "service_role", fn, a) as Promise<any>;
const staff = (fn: string, a: Record<string, unknown> = {}) => localRpc(db, "authenticated", fn, a, LOCAL_STAFF_ID) as Promise<any>;
const WED = "2026-12-30T12:00:00+08:00";
const line = (item_id: string, qty: number, extra = {}) => ({ item_id, qty, ...extra });
const token = async (no: number) => {
  const t = (await staff("staff_board")).tables.find((x: any) => x.no === no);
  if (!t.opened_at) await staff("staff_open_table", { p_no: no });
  return (await pub("resolve_table_code", { p_code: t.code })).token as string;
};
const dine = (t: string, items: unknown[], extra = {}) => pub("place_dine_in_order", { p_token: t, p_request_id: randomUUID(), p_device: "d1", p_items: items, p_restrictions: [], p_locale: "ja", p_note: "", ...extra });
const take = (extra = {}, items: unknown[] = [line("rice", 1)]) => pub("place_takeout_order", { p_source: "phone", p_request_id: randomUUID(), p_name: "Test", p_phone: "0900000000", p_mode: "asap", p_at: null, p_bag: false, p_utensils: false, p_items: items, p_restrictions: [], p_locale: "en", p_note: "", p_now: WED, ...extra });
beforeAll(async () => { db = await createLocalDb(); });

describe("RLS と権限", () => {
  it("全テーブルで RLS が有効", async () => {
    const r = await db.query("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
    expect(r.rows).toEqual([]);
  });
  it("anon は表も関数も使えない", async () => {
    const t = await db.query<{ tablename: string }>("select tablename from pg_tables where schemaname='public'");
    for (const { tablename } of t.rows) await expect(db.transaction(async (x) => { await x.exec("set local role anon"); await x.query(`select * from ${tablename}`); }), tablename).rejects.toThrow(/permission denied/);
    const f = await db.query("select proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon', oid, 'execute')");
    expect(f.rows).toEqual([]);
  });
  it("ログイン済みでも店員登録がなければ何もできない", async () => {
    const other = "00000000-0000-0000-0000-000000000002";
    await expect(localRpc(db, "authenticated", "staff_board", {}, other)).rejects.toThrow("FORBIDDEN");
    const rows = await db.transaction(async (x) => { await x.query("select set_config('request.jwt.sub',$1,true)", [other]); await x.exec("set local role authenticated"); return (await x.query("select * from dining_tables")).rows; });
    expect(rows).toEqual([]);
    await expect(db.transaction(async (x) => { await x.query("select set_config('request.jwt.sub',$1,true)", [other]); await x.exec("set local role authenticated"); await x.query("insert into staff_profiles(user_id) values ($1)", [other]); })).rejects.toThrow(/permission denied/);
  });
  it("店員はお客様用の関数を直接呼べない", async () => { await expect(staff("purge_personal_data")).rejects.toThrow(/permission denied/); });
});

describe("内用の注文", () => {
  it("最低数を DB でも検証する", async () => {
    const t = await token(1);
    await expect(dine(t, [line("guotie", 4)])).rejects.toThrow("MIN_QTY:guotie");
    await expect(dine(t, [line("shuijiao", 9)])).rejects.toThrow("MIN_QTY:shuijiao");
    expect((await dine(t, [line("guotie", 2), line("guotie", 3), line("shuijiao", 10)])).total).toBe(90);
  });
  it("不正な数量・売切・送られてきた価格を無視", async () => {
    const t = await token(1);
    for (const q of [0, -3, 100]) await expect(dine(t, [line("rice", q)])).rejects.toThrow(/BAD_QTY/);
    await staff("staff_update_item", { p_id: "tofu", p_patch: { is_sold_out: true } });
    await expect(dine(t, [line("tofu", 1)])).rejects.toThrow("SOLD_OUT:tofu");
    expect((await dine(t, [line("rice", 1, { price: 1, unit_price: 1 })])).total).toBe(10);
  });
  it("二重送信は1件になり、会計後は旧トークンが無効", async () => {
    const t = await token(2), id = randomUUID();
    const a = await dine(t, [line("rice", 2)], { p_request_id: id }), b = await dine(t, [line("rice", 2)], { p_request_id: id });
    expect(b.id).toBe(a.id);
    await dine(t, [line("kongrou", 1)]);
    expect((await pub("get_session_orders", { p_token: t })).total).toBe(95);
    expect((await staff("staff_close_table", { p_no: 2 })).total).toBe(95);
    await expect(dine(t, [line("rice", 1)])).rejects.toThrow("SESSION_CLOSED");
    expect(await token(2)).not.toBe(t);
  });
  it("新しい端末の初回だけ要確認。申告と備考が店側に届く", async () => {
    const t = await token(3);
    await dine(t, [line("hongyou", 1, { modifiers: ["no_scallion", "hot"], conflicts: [{ code: "a:peanut", tags: [] }] })], { p_restrictions: [{ code: "a:peanut" }, { code: "other", note: "kiwi" }] });
    await dine(t, [line("rice", 1)]);
    const o = (await staff("staff_board")).orders.filter((x: any) => x.table_no === 3);
    expect(o.map((x: any) => x.needs_review)).toEqual([true, false]);
    expect(o[0].restrictions).toEqual([{ code: "a:peanut", note: "" }, { code: "other", note: "kiwi" }]);
    expect(o[0].items[0].modifiers).toEqual(["no_scallion"]); // この料理で選べない hot は捨てる
  });
  it("QR再発行で旧コードが無効になる", async () => {
    const code = async () => (await staff("staff_board")).tables[8].code; const old = await code();
    await staff("staff_reissue_code", { p_no: 9 });
    expect(await code()).not.toBe(old); expect(await pub("resolve_table_code", { p_code: old })).toBeFalsy();
  });
});

describe("持ち帰り", () => {
  it("番号は日ごとの連番", async () => { const a = await take({ p_phone: "0911111111" }), b = await take({ p_phone: "0911111112" }); expect(b.pickup_no).toBe(a.pickup_no + 1); expect((await take({ p_phone: "0911111113", p_now: "2026-12-31T12:00:00+08:00" })).pickup_no).toBe(1); });
  it("名前と、スマホ注文の電話番号は必須", async () => {
    await expect(take({ p_name: " " })).rejects.toThrow("NAME_REQUIRED");
    await expect(take({ p_phone: "" })).rejects.toThrow("PHONE_REQUIRED");
    await expect(take({ p_phone: "12" })).rejects.toThrow("PHONE_INVALID");
    expect((await take({ p_source: "kiosk", p_phone: "" })).pickup_no).toBeGreaterThan(0);
  });
  it.each([["2027-01-02T12:00:00+08:00", "CLOSED_DAY"], ["2026-12-30T10:00:00+08:00", "BEFORE_OPEN"], ["2026-12-30T22:31:00+08:00", "AFTER_LAST_ORDER"]])("%s → %s", async (p_now, e) => { await expect(take({ p_now })).rejects.toThrow(e); });
  it.each(["2026-12-30T12:15:00+08:00", "2026-12-30T12:40:00+08:00", "2026-12-30T22:45:00+08:00", "2026-12-31T12:30:00+08:00"])("時間指定 %s は拒否", async (p_at) => { await expect(take({ p_mode: "scheduled", p_at })).rejects.toThrow("INVALID_PICKUP_TIME"); });
  it("画面が出す受取枠を DB がすべて受け付ける", async () => {
    const m = (await pub("get_menu")) as RawMenu;
    const { slots } = pickupOptions(m.settings, m.closures, new Date(WED));
    expect(slots.length).toBeGreaterThan(30);
    for (const s of slots) await pub("check_pickup", { p_mode: "scheduled", p_at: s, p_now: WED });
  });
  it("持ち帰り不可の品", async () => { await staff("staff_update_item", { p_id: "egg_half", p_patch: { takeout_allowed: false } }); await expect(take({ p_phone: "0922222222" }, [line("egg_half", 1)])).rejects.toThrow("NO_TAKEOUT"); });
  it("同じ電話番号の未受取は3件まで", async () => { for (let i = 0; i < 3; i++) await take({ p_phone: "0933333333" }); await expect(take({ p_phone: "0933333333" })).rejects.toThrow("TOO_MANY"); });
  it("保存期間後に個人情報が消える", async () => {
    await take({ p_phone: "0944444444", p_now: "2026-11-04T12:00:00+08:00", p_restrictions: [{ code: "halal" }] });
    expect(await pub("purge_personal_data", { p_now: WED })).toBe(1);
    expect((await db.query("select 1 from orders where customer_phone='0944444444'")).rows).toEqual([]);
  });
});

describe("店主確認チェックリスト", () => {
  const conflicts = async (id: string, code: string) => findConflicts(buildMenu(await pub("get_menu"), (p) => p).items.find((i) => i.id === id)!.tags, [code]);
  it("全質問に、はい・いいえの両方の効果があり、同じ対象を2つの質問が奪い合わない", async () => {
    const r = await db.query<{ code: string; effects: any[] }>("select code, effects from checklist_questions");
    const owner = new Map<string, string>();
    for (const q of r.rows) for (const w of [true, false]) {
      expect(q.effects.some((e) => e.when === w), q.code).toBe(true);
      for (const e of q.effects) { const k = [e.op, e.item, e.ingredient, e.tag, e.modifier].join("|"); expect(owner.get(k) ?? q.code, k).toBe(q.code); owner.set(k, q.code); }
    }
  });
  it("魚丸に豚なしと答えても、だしが未確認なら豚肉NGのまま", async () => {
    await staff("staff_answer_checklist", { p_code: "fishball_pork", p_answer: false });
    expect(await conflicts("fishball", "no_pork")).toHaveLength(1);
    await staff("staff_answer_checklist", { p_code: "broth_pork", p_answer: false });
    expect(await conflicts("fishball", "no_pork")).toHaveLength(0);
    await staff("staff_answer_checklist", { p_code: "broth_pork", p_answer: true });
    expect(await conflicts("fishball", "no_pork")).toHaveLength(1);
  });
  it("回答で confirmed になり、履歴が残る。温度の選択肢も増減する", async () => {
    await staff("staff_answer_checklist", { p_code: "peanut_guabao", p_answer: false });
    expect(await conflicts("guabao", "a:peanut")).toHaveLength(0);
    const l = await db.query("select presence, verification from menu_item_ingredients where item_id='guabao' and ingredient_id='peanut_powder'");
    expect(l.rows[0]).toEqual({ presence: "not_contains", verification: "confirmed" });
    expect((await db.query("select 1 from audit_logs where table_name='checklist_answers'")).rows.length).toBeGreaterThan(0);
    await staff("staff_answer_checklist", { p_code: "tea_ice", p_answer: true });
    const tea = ((await pub("get_menu")) as RawMenu).items.find((i) => i.id === "blacktea")!;
    expect(tea.modifiers.map((m) => m.code)).toEqual(["ice"]);
  });
  it("シードの再投入で店主の確認結果が消えない", async () => {
    const { readFileSync } = await import("node:fs");
    await db.exec(readFileSync("supabase/seed.sql", "utf8"));
    expect(await conflicts("guabao", "a:peanut")).toHaveLength(0);
  });
});

describe("店側の操作", () => {
  it("状態変更・会計・集計・呼出", async () => {
    const o = await take({ p_phone: "0955555555", p_now: "2027-03-01T12:00:00+08:00" }, [line("rouzao_l", 2)]);
    await staff("staff_set_status", { p_order: o.id, p_status: "ready" });
    expect((await pub("get_pickup_display", { p_now: "2027-03-01T12:00:00+08:00" })).ready).toEqual([o.pickup_no]);
    await staff("staff_pay_order", { p_order: o.id });
    await expect(staff("staff_pay_order", { p_order: o.id })).rejects.toThrow("ALREADY_PAID");
    const r = await staff("staff_report", { p_from: "2027-03-01", p_to: "2027-03-01" });
    expect(r.days[0]).toMatchObject({ total: 110, paid: 110, takeout: 110 }); expect(r.items).toEqual([{ item_id: "rouzao_l", qty: 2, amount: 110 }]);
    const t = await token(4);
    await pub("create_service_call", { p_token: t, p_kind: "bill" }); await pub("create_service_call", { p_token: t, p_kind: "bill" });
    expect((await staff("staff_board")).calls.filter((c: any) => c.table_no === 4)).toHaveLength(1);
  });
  it("矛盾する営業時間は保存できない", async () => { await expect(staff("staff_update_settings", { p_patch: { last_order_time: "23:30" } })).rejects.toThrow("BAD_HOURS"); });
});
