import { useEffect, useState } from "react";
import { translate, type Key } from "@/i18n";
import { classifyItems, profitPlan, summarize, timeSaved, toleratedDrop, type SaleItem, type SaleOrder, type Verdict } from "@/lib/domain/insights";
import type { Menu } from "@/lib/domain/types";
import { listen, sales } from "./shop";
import { useSaved } from "./store";

const nt = (n: number) => `NT$${Math.round(n).toLocaleString("ja-JP")}`;
const VERDICT: Record<Verdict, [string, string]> = {
  star: ["看板", "このまま目立つ位置に置く"], popular: ["人気だが利益が薄い", "値段か量、セットを見直す"],
  hidden: ["利益は良いが出ていない", "写真とおすすめ表示を試す"], review: ["見直し候補", "外すか、作り方を簡単にする"],
};

/** 1系列の棒グラフ。棒に触れると値が出て、同じ数字を表でも読める */
function Bars({ title, unit, rows }: { title: string; unit: string; rows: { label: string; value: number; off?: boolean }[] }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.value)), top = rows.findIndex((r) => r.value === max);
  return (
    <figure className="rounded-xl border border-line bg-white p-4">
      <figcaption className="font-bold">{title}<span className="ml-2 text-sm font-normal text-sub">{unit}</span></figcaption>
      <div className="mt-8 flex h-40 items-end border-b border-line" onMouseLeave={() => setOn(null)}>
        {rows.map((r, i) => (
          <button key={r.label} type="button" aria-label={`${r.label} ${nt(r.value)}`} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}>
            <span className={`w-full max-w-6 rounded-t bg-brand ${on === null || on === i ? "" : "opacity-50"}`} style={{ height: `${(r.value / max) * 100}%`, marginInline: 1 }} />
            {(on === i || (on === null && i === top)) && <span className="pointer-events-none absolute z-10 rounded bg-white px-1 text-sm font-bold whitespace-nowrap tabular-nums" style={{ bottom: `calc(${(r.value / max) * 100}% + 2px)` }}>{nt(r.value)}</span>}
          </button>))}
      </div>
      <div className="flex text-center text-sm text-sub">{rows.map((r) => <span key={r.label} className="flex-1">{r.label}</span>)}</div>
      <details className="mt-2 text-sm"><summary className="cursor-pointer text-sub">数字の表で見る</summary><table className="mt-2 w-full"><tbody>{rows.map((r) => <tr key={r.label} className="border-t border-line"><th scope="row" className="py-1 text-left font-normal">{r.label}{r.off && "（定休日）"}</th><td className="text-right tabular-nums">{nt(r.value)}</td></tr>)}</tbody></table></details>
    </figure>
  );
}
const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => <div className="rounded-xl border border-line bg-white p-4"><p className="text-sub">{label}</p><p className="text-2xl font-bold tabular-nums">{value}</p>{note && <p className="text-sm text-sub">{note}</p>}</div>;
const Num = ({ label, value, set, suffix = "NT$", step = 1, max }: { label: string; value: number; set: (n: number) => void; suffix?: string; step?: number; max?: number }) => <label className="block">{label}<span className="mt-1 flex items-center gap-2"><input type="number" min={0} max={max} step={step} className="field text-right tabular-nums" value={value} onChange={(e) => set(Math.min(max ?? Infinity, Math.max(0, Number(e.target.value) || 0)))} /><span className="w-10 text-sm text-sub">{suffix}</span></span></label>;

const COST = { foodRate: 35, rent: 30000, labor: 90000, other: 15000, system: 1500, minutes: 2, wage: 200, adoption: 60, raise: 5 };
export function Business({ menu }: { menu: Menu }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<{ orders: SaleOrder[]; items: SaleItem[]; from: string; to: string } | null>(null);
  const [c, setC] = useSaved("cost", COST);
  const [costs, setCosts] = useSaved<Record<string, number>>("item-cost", {});
  useEffect(() => { let on = true; const run = () => void sales(days).then((d) => on && setData(d)); run(); const stop = listen(run); return () => { on = false; stop(); }; }, [days]);
  if (!data) return <p>読み込み中…</p>;
  const s = summarize(data.orders), rate = c.foodRate / 100, set = (p: Partial<typeof COST>) => setC({ ...c, ...p });
  const name = (id: string) => menu.items.find((m) => m.id === id)?.t.ja?.name ?? id;
  const items = classifyItems(data.items, menu.items.filter((m) => m.is_active).map((m) => { const p = m.price * m.min_qty; return { id: m.id, portionPrice: p, cost: costs[m.id] ?? p * rate }; })).sort((a, b) => b.profit - a.profit);
  const weeks = 7 - menu.settings.closed_weekdays.length, openDays = Math.round((weeks * 365) / 12 / 7);
  const plan = profitPlan({ perOrder: s.perOrder, foodRate: rate, rent: c.rent, labor: c.labor, other: c.other, system: c.system, openDays, ordersPerDay: s.ordersPerDay });
  const saved = timeSaved(s.ordersPerDay, openDays, c.minutes, c.wage, c.adoption / 100), drop = toleratedDrop(rate, c.raise / 100);
  return (
    <div className="space-y-8">
      <p className="rounded-lg bg-warn-soft p-3 font-medium text-warn">過去の売上はすべて<b>見本の数字</b>です。お店の実績ではありません。「画面の確認」で入れた注文は、今日の分として足されます。</p>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold">売上のようす</h2><select aria-label="期間" className="field w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>7日間</option><option value={14}>14日間</option><option value={30}>30日間</option></select><span className="text-sm text-sub">{data.from} 〜 {data.to}（売上のあった {s.days} 日）</span></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="売上の合計" value={nt(s.total)} /><Stat label="1日あたり" value={nt(s.perDay)} note={`${s.ordersPerDay.toFixed(1)} 件`} /><Stat label="注文1件の平均" value={nt(s.perOrder)} note="同じ卓の追加注文は別の1件" /><Stat label="持ち帰りの割合" value={`${Math.round(s.takeoutShare * 100)}%`} note="金額の割合" /></div>
        <div className="grid gap-3 xl:grid-cols-2"><Bars title="時間帯" unit="1日あたりの平均" rows={s.hour.filter((h) => h.hour >= Number(menu.settings.open_time.slice(0, 2)) && h.hour <= Number(menu.settings.last_order_time.slice(0, 2))).map((h) => ({ label: `${h.hour}`, value: h.average }))} />
          <Bars title="曜日" unit="その曜日1日の平均" rows={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: "日月火水木金土"[d], value: s.weekday[d].average, off: menu.settings.closed_weekdays.includes(d) }))} /></div>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">どの品に力を入れるか</h2>
        <p>売れた数と、1品で残るお金（売値から材料費を引いた額）で4つに分けています。材料費を入れると判定が変わります。空欄は「食材費の割合」{c.foodRate}% で仮に計算します。</p>
        <div className="max-h-[560px] overflow-auto rounded-xl border border-line bg-white"><table className="w-full min-w-[860px]"><thead className="sticky top-0 z-10 bg-white text-sub"><tr>{["品", "売れた数", "売上", "売値", "材料費", "1品で残る", "残る合計", "判定とヒント"].map((h, i) => <th key={h} scope="col" className={`border-b border-line px-3 py-2 font-medium whitespace-nowrap ${i && i < 7 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody className="tabular-nums">{items.map((r) => <tr key={r.item_id} className="border-b border-line last:border-0"><th scope="row" className="px-3 py-2 text-left font-medium">{name(r.item_id)}</th><td className="px-3 text-right">{Math.round(r.portions)}</td><td className="px-3 text-right">{nt(r.amount)}</td><td className="px-3 text-right">{nt(r.price)}</td>
            <td className="px-3 text-right"><input type="number" min={0} aria-label={`${name(r.item_id)}の材料費`} className="field w-24 text-right" placeholder={`仮 ${Math.round(r.price * rate)}`} value={costs[r.item_id] ?? ""} onChange={(e) => { const n = { ...costs }; if (e.target.value === "") delete n[r.item_id]; else n[r.item_id] = Math.max(0, Number(e.target.value)); setCosts(n); }} /></td>
            <td className="px-3 text-right">{nt(r.margin)}</td><td className="px-3 text-right">{nt(r.profit)}</td><td className="px-3 py-2"><b>{VERDICT[r.verdict][0]}</b><br /><span className="text-sm text-sub">{VERDICT[r.verdict][1]}</span></td></tr>)}</tbody></table></div>
        <p className="text-sm text-sub">餃子などは、最低注文数を1品として数えています。</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">1か月の採算を試す</h2>
        <p>最初から入っている経費は<b>仮の数字</b>です。お店の数字に変えると、この端末に残ります。</p>
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="grid content-start gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2"><Num label="食材費の割合" suffix="%" max={100} value={c.foodRate} set={(n) => set({ foodRate: n })} /><Num label="家賃（月）" step={1000} value={c.rent} set={(n) => set({ rent: n })} /><Num label="人件費（月）" step={1000} value={c.labor} set={(n) => set({ labor: n })} /><Num label="光熱費など（月）" step={1000} value={c.other} set={(n) => set({ other: n })} /><Num label="システム費（月）" step={100} value={c.system} set={(n) => set({ system: n })} /><p className="self-end text-sm text-sub">営業日は月 {openDays} 日で計算（定休日の設定から）</p></div>
          <div className="grid content-start gap-3 sm:grid-cols-2"><Stat label="1か月の利益の見込み" value={`${plan.profit < 0 ? "−" : ""}${nt(Math.abs(plan.profit))}`} note={plan.profit < 0 ? "赤字の見込み" : "黒字の見込み"} /><Stat label="赤字にならない注文数" value={plan.breakEvenOrders === null ? "計算できません" : `1日 ${plan.breakEvenOrders} 件`} note={plan.breakEvenOrders === null ? "食材費が高すぎます" : `いまは1日 ${s.ordersPerDay.toFixed(1)} 件`} />
            <div className="rounded-xl border border-line bg-white p-4 sm:col-span-2"><Num label="全品を値上げしたら" suffix="%" max={100} value={c.raise} set={(n) => set({ raise: n })} /><p className="mt-3">{drop === null ? "計算できません" : <>注文が <b className="text-xl tabular-nums">{(drop * 100).toFixed(1)}%</b> 減るまでなら、残るお金は今より減りません。</>}</p></div></div>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold">QR注文で浮く時間</h2>
        <div className="grid gap-5 xl:grid-cols-2"><div className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-3"><Num label="注文1件で短くなる時間" suffix="分" step={0.5} value={c.minutes} set={(n) => set({ minutes: n })} /><Num label="時給" value={c.wage} set={(n) => set({ wage: n })} /><Num label="QRで注文する割合" suffix="%" max={100} value={c.adoption} set={(n) => set({ adoption: n })} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><Stat label="1か月に浮く時間" value={`${saved.hours.toFixed(0)} 時間`} note={`時給に直すと ${nt(saved.value)}`} /><Stat label="システム費を引くと" value={`${saved.value < c.system ? "−" : ""}${nt(Math.abs(saved.value - c.system))}`} note="1か月あたり" /></div></div>
        <p className="text-sm text-sub">短くなる時間と使う割合は仮の数字です。実際にお店で計ってから判断してください。浮いた時間がそのまま人件費の減額になるわけではありません。</p>
      </section>
    </div>
  );
}
export const ja = (k: string) => translate("ja", k as Key);
