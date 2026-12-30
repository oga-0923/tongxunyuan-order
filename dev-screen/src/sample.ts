import { taipei } from "@/lib/domain/hours";
import type { Menu } from "@/lib/domain/types";

/** 毎回同じ結果になる乱数。見本の数字が開くたびに変わると、比べられないため */
function random(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
// 台湾の食堂を想定した仮の混み方（時刻 → 重み）。実績ではない
const HOURS: [number, number][] = [[10, 2], [11, 9], [12, 14], [13, 8], [14, 3], [15, 2], [16, 3], [17, 8], [18, 13], [19, 10], [20, 6], [21, 3], [22, 1]];
const DAY = [1.15, 0.85, 0.9, 0.95, 1, 1.2, 0];

/** 過去30日分の「見本の売上」。実在の売上ではない */
export function makeSales(menu: Menu, today: Date) {
  const rnd = random(42);
  const pick = <T,>(l: [T, number][]) => { let r = rnd() * l.reduce((n, x) => n + x[1], 0); for (const [v, w] of l) if ((r -= w) <= 0) return v; return l[l.length - 1][0]; };
  const weight = menu.items.map((m, i): [typeof m, number] => [m, (m.is_signature ? 6 : 2) + ((i * 7) % 5)]);
  const orders: Record<string, unknown>[] = [], lines: Record<string, unknown>[] = [];
  for (let back = 30; back >= 1; back--) {
    const d = taipei(new Date(today.getTime() - back * 86400_000));
    if (menu.settings.closed_weekdays.includes(d.weekday)) continue;
    const n = Math.round(58 * DAY[d.weekday] * (0.88 + rnd() * 0.24));
    for (let k = 0, no = 0; k < n; k++) {
      const id = crypto.randomUUID(), takeout = rnd() < 0.32, h = pick(HOURS);
      const m = Math.floor(rnd() * 30) + (h === 10 ? 30 : 0), chosen = new Map<string, number>();
      for (let c = 1 + Math.floor(rnd() * 3); c > 0; c--) { const it = pick(weight); chosen.set(it.id, (chosen.get(it.id) ?? 0) + it.min_qty); }
      let total = 0;
      for (const [item, qty] of chosen) { const price = menu.items.find((x) => x.id === item)!.price; total += price * qty; lines.push({ order: id, item, qty, price }); }
      orders.push({ id, type: takeout ? "takeout" : "dine_in", session: takeout ? null : crypto.randomUUID(), table: takeout ? null : 1 + Math.floor(rnd() * 10), pickup: takeout ? ++no : null, date: d.date, total, at: `${d.date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+08:00` });
    }
  }
  return { orders, lines };
}
