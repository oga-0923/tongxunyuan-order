// 経営の見える化に使う計算。画面にもDBにも依存しないので、本番の売上にもそのまま使える
export type SaleOrder = { date: string; hour: number; weekday: number; total: number; type: "dine_in" | "takeout" };
export type SaleItem = { item_id: string; portions: number; amount: number };

export function summarize(orders: SaleOrder[]) {
  const sum = (l: SaleOrder[]) => l.reduce((n, o) => n + o.total, 0);
  const days = new Set(orders.map((o) => o.date)).size;
  const total = sum(orders), takeout = orders.filter((o) => o.type === "takeout");
  // 曜日は「その曜日が何日あったか」で割る。割らないと、期間に多く含まれる曜日が大きく見える
  const weekday = Array.from({ length: 7 }, (_, d) => { const l = orders.filter((o) => o.weekday === d); return { weekday: d, average: l.length ? sum(l) / new Set(l.map((o) => o.date)).size : 0 }; });
  const hour = Array.from({ length: 24 }, (_, h) => ({ hour: h, average: days ? sum(orders.filter((o) => o.hour === h)) / days : 0 }));
  return { days, total, count: orders.length, perOrder: orders.length ? total / orders.length : 0, perDay: days ? total / days : 0, ordersPerDay: days ? orders.length / days : 0, takeoutShare: total ? sum(takeout) / total : 0, weekday, hour };
}

export type Verdict = "star" | "popular" | "hidden" | "review";
export type ItemInsight = { item_id: string; portions: number; amount: number; price: number; cost: number; margin: number; profit: number; verdict: Verdict };
/**
 * 人気（売れた数）と1品の粗利で4つに分ける。飲食店の「メニューエンジニアリング」の考え方で、
 * 人気の基準は「全品が均等に売れた場合の70%」、粗利の基準は「売れた数で重みをつけた平均」
 */
export function classifyItems(sales: SaleItem[], menu: { id: string; portionPrice: number; cost: number }[]): ItemInsight[] {
  const rows = menu.map((m) => { const s = sales.find((x) => x.item_id === m.id); const margin = m.portionPrice - m.cost, portions = s?.portions ?? 0; return { item_id: m.id, portions, amount: s?.amount ?? 0, price: m.portionPrice, cost: m.cost, margin, profit: margin * portions }; });
  const sold = rows.reduce((n, r) => n + r.portions, 0);
  if (!sold) return rows.map((r) => ({ ...r, verdict: "review" }));
  const popular = (sold / rows.length) * 0.7, avgMargin = rows.reduce((n, r) => n + r.profit, 0) / sold;
  return rows.map((r) => { const p = r.portions >= popular, m = r.margin >= avgMargin; return { ...r, verdict: p ? (m ? "star" : "popular") : m ? "hidden" : "review" } as ItemInsight; });
}

export type Costs = { perOrder: number; foodRate: number; rent: number; labor: number; other: number; system: number; openDays: number; ordersPerDay: number };
export function profitPlan(c: Costs) {
  const fixed = c.rent + c.labor + c.other + c.system, gain = c.perOrder * (1 - c.foodRate);
  const monthlyOrders = c.ordersPerDay * c.openDays;
  return {
    fixed, sales: monthlyOrders * c.perOrder, profit: monthlyOrders * gain - fixed,
    // 1件売って残るお金がなければ、何件売っても黒字にならない
    breakEvenOrders: gain > 0 && c.openDays > 0 ? Math.ceil(fixed / c.openDays / gain) : null,
  };
}
/** 値上げした後、注文が何割減るまでなら粗利の合計が減らないか。値下げなら必要な増加割合（負の値） */
export function toleratedDrop(foodRate: number, raise: number) {
  const before = 1 - foodRate, after = before + raise;
  return after > 0 ? raise / after : null;
}
export function timeSaved(ordersPerDay: number, openDays: number, minutesPerOrder: number, wage: number, adoption: number) {
  const hours = (ordersPerDay * openDays * adoption * minutesPerOrder) / 60;
  return { hours, value: hours * wage };
}
