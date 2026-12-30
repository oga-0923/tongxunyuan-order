import { describe, expect, it } from "vitest";
import { belowMinimum, subtotal } from "@/lib/domain/cart";
import { aggregateTags, ALLERGENS, DIET_FILTERS, DIET_TAGS, findConflicts } from "@/lib/domain/dietary";
import { pickupOptions } from "@/lib/domain/hours";
import type { Presence, RawMenu, Verification } from "@/lib/domain/types";
import { INGREDIENTS } from "../../supabase/seed/ingredients";
import { ITEMS } from "../../supabase/seed/menu";

const parse = (s: string) => s.split(" ").filter(Boolean).map((x) => ({ code: x.replace("?", ""), presence: (x.endsWith("?") ? "may_contain" : "contains") as Presence, verification: "estimated" as const }));
const master: RawMenu["ingredients"] = Object.fromEntries(Object.entries(INGREDIENTS).map(([id, r]) => [id, { names: {}, tags: parse(r[3]).map((t) => ({ ...t, tag: t.code })) }]));
const tagsOf = (id: string) => aggregateTags({ ingredients: parse(ITEMS.find((i) => i.id === id)!.ing).map((l) => ({ ...l, id: l.code })), tags: [] }, master).tags;
const passes = (code: string) => ITEMS.filter((i) => !findConflicts(tagsOf(i.id), [code]).length).map((i) => i.id);

describe("最低注文数", () => {
  const items = [{ id: "guotie", min_qty: 5, price: 6 }, { id: "shuijiao", min_qty: 10, price: 6 }];
  it.each([["guotie", 4, false], ["guotie", 5, true], ["shuijiao", 9, false], ["shuijiao", 10, true]])("%s %i顆 → %s", (id, qty, ok) => {
    expect(belowMinimum([{ item_id: id, qty }], items).length === 0).toBe(ok);
  });
  it("備考違いで行が分かれても合計で数える", () => expect(belowMinimum([{ item_id: "guotie", qty: 2 }, { item_id: "guotie", qty: 3 }], items)).toEqual([]));
  it("小計", () => expect(subtotal([{ item_id: "shuijiao", qty: 10 }], items)).toBe(60));
});

describe("食事制限フィルター（シードデータ全28品）", () => {
  // 依頼書の表で豚・ラードの記載がある品。判定ロジックとは別に手で列挙している
  const PORK = ["roubao", "guabao", "fantuan_plain", "fantuan_sig", "guotie", "shuijiao", "hongyou", "rouzao_s", "rouzao_l", "chicken", "kongrou", "dapao", "fishball", "gongwan", "mixball", "ludan", "luwan_tofu", "luwan", "tofu", "kongrou_single"];
  it("豚肉NGで豚・ラードを含む品と可能性のある品がすべて除外される", () => {
    const ok = passes("no_pork");
    for (const id of PORK) expect(ok, id).not.toContain(id);
    expect(ok).toEqual(["rice", "soymilk", "blacktea"]);
  });
  it("甲殻類・貝類NG", () => { const ok = passes("no_shellfish"); for (const id of ["seafood_congee", "seafood_soup", "dapao", "fishball", "mixball"]) expect(ok).not.toContain(id); });
  it("落花生は「可能性あり」も除外", () => { const ok = passes("a:peanut"); expect(ok).not.toContain("guabao"); expect(ok).not.toContain("hongyou"); });
  it("五辛・肉・魚を含む品は仏教素食で除外", () => expect(passes("buddhist")).toEqual(["rice"]));
  it("ヴィーガンは卵と乳の可能性も除外", () => expect(passes("vegan")).toEqual(["rice"]));
  it("ハラール観点は豚・酒・確認できない肉を除外", () => expect(passes("halal")).toEqual(["rice", "soymilk", "blacktea"]));
  it("フィルターは定義済みのタグだけを参照する（綴り間違いで素通りしない）", () => {
    const all: string[] = [...ALLERGENS, ...DIET_TAGS];
    for (const t of Object.values(DIET_FILTERS).flat()) expect(all).toContain(t);
  });
});

describe("状態の集計", () => {
  const one = (link: Presence, tag: Presence, v: Verification = "confirmed") =>
    aggregateTags({ ingredients: [{ id: "x", presence: link, verification: v }], tags: [] }, { x: { names: {}, tags: [{ tag: "pork", presence: tag, verification: v }] } });
  it("不明は危険側に倒す", () => { expect(one("unknown", "contains").tags[0].presence).toBe("may_contain"); expect(one("contains", "unknown").tags[0].presence).toBe("may_contain"); });
  it("含まないと確認できたときだけ外れる", () => expect(one("not_contains", "contains").tags).toEqual([]));
  it("推定が1つでもあれば estimated", () => { expect(one("contains", "contains", "estimated").estimated).toBe(true); expect(one("contains", "contains").estimated).toBe(false); });
  it("片方の材料が豚なしでも、別の材料が豚なら残る", () => {
    const r = aggregateTags({ ingredients: [{ id: "a", presence: "not_contains", verification: "confirmed" }, { id: "b", presence: "may_contain", verification: "confirmed" }], tags: [] },
      { a: { names: {}, tags: [{ tag: "pork", presence: "contains", verification: "confirmed" }] }, b: { names: {}, tags: [{ tag: "pork", presence: "contains", verification: "confirmed" }] } });
    expect(r.tags[0]).toMatchObject({ tag: "pork", presence: "may_contain" });
  });
});

describe("持ち帰りの受取時間", () => {
  const s = { open_time: "10:30:00", last_order_time: "22:30:00", closed_weekdays: [6], slot_minutes: 15, min_lead_minutes: 20, takeout_enabled: true };
  const at = (t: string) => new Date(`${t}:00+08:00`);
  it("平日の営業中", () => { const r = pickupOptions(s, [], at("2026-12-30T12:00")); expect(r.asap).toBe(true); expect(r.slots[0]).toBe(at("2026-12-30T12:30").toISOString()); expect(r.slots.at(-1)).toBe(at("2026-12-30T22:30").toISOString()); });
  it("土曜は選べない", () => expect(pickupOptions(s, [], at("2027-01-02T12:00"))).toEqual({ asap: false, slots: [], reason: "CLOSED_DAY" }));
  it("日本時間で土曜でも、台湾が金曜なら営業日", () => expect(pickupOptions(s, [], new Date("2027-01-01T14:00:00Z")).asap).toBe(true));
  it("臨時休業日", () => expect(pickupOptions(s, ["2026-12-30"], at("2026-12-30T12:00")).reason).toBe("CLOSED_DAY"));
  it("開店前は時間指定だけ", () => { const r = pickupOptions(s, [], at("2026-12-30T09:00")); expect(r.asap).toBe(false); expect(r.slots[0]).toBe(at("2026-12-30T10:30").toISOString()); });
  it("ラストオーダー後", () => expect(pickupOptions(s, [], at("2026-12-30T22:31")).reason).toBe("AFTER_LAST_ORDER"));
});
