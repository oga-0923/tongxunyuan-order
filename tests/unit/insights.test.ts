import { describe, expect, it } from "vitest";
import { classifyItems, profitPlan, summarize, timeSaved, toleratedDrop } from "@/lib/domain/insights";

describe("経営の計算", () => {
  it("曜日の平均は、その曜日の日数で割る", () => {
    const o = (date: string, weekday: number, total: number) => ({ date, weekday, total, hour: 12, type: "dine_in" as const });
    const s = summarize([o("2026-12-01", 2, 100), o("2026-12-08", 2, 300), o("2026-12-02", 3, 150)]);
    expect(s.weekday[2].average).toBe(200);
    expect(s.weekday[3].average).toBe(150);
    expect(s.hour[12].average).toBeCloseTo(550 / 3);
    expect(s.perOrder).toBeCloseTo(550 / 3);
  });
  it("売上が無くても0で割らない", () => {
    const s = summarize([]);
    expect([s.total, s.perOrder, s.perDay, s.takeoutShare]).toEqual([0, 0, 0, 0]);
    expect(classifyItems([], [{ id: "a", portionPrice: 50, cost: 10 }])[0].verdict).toBe("review");
  });
  it("人気と粗利で4つに分ける", () => {
    const m = (id: string, portionPrice: number, cost: number) => ({ id, portionPrice, cost });
    const s = (item_id: string, portions: number) => ({ item_id, portions, amount: 0 });
    const r = classifyItems([s("a", 100), s("b", 100), s("c", 5), s("d", 5)], [m("a", 100, 30), m("b", 40, 30), m("c", 100, 30), m("d", 40, 30)]);
    expect(r.map((x) => x.verdict)).toEqual(["star", "popular", "hidden", "review"]);
  });
  it("損益分岐の件数で、利益がちょうど0以上に変わる", () => {
    const c = { perOrder: 100, foodRate: 0.4, rent: 30000, labor: 60000, other: 9000, system: 1000, openDays: 25, ordersPerDay: 0 };
    const n = profitPlan(c).breakEvenOrders!;
    expect(profitPlan({ ...c, ordersPerDay: n }).profit).toBeGreaterThanOrEqual(0);
    expect(profitPlan({ ...c, ordersPerDay: n - 1 }).profit).toBeLessThan(0);
    expect(profitPlan({ ...c, foodRate: 1 }).breakEvenOrders).toBeNull();
  });
  it("値上げで許される減り方なら、粗利の合計は変わらない", () => {
    const drop = toleratedDrop(0.35, 0.1)!;
    expect(1000 * (1 - drop) * (0.65 + 0.1)).toBeCloseTo(1000 * 0.65);
  });
  it("短縮できる時間", () => expect(timeSaved(60, 25, 2, 200, 0.5)).toEqual({ hours: 25, value: 5000 }));
});
