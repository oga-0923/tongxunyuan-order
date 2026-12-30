"use client";
import { useEffect, useState } from "react";
import { api, staffCall } from "@/lib/client";
import { money } from "@/lib/domain/cart";
import { taipei } from "@/lib/domain/hours";
import type { Menu } from "@/lib/domain/types";
import { useI18n } from "../i18n";

type R = { days: { date: string; orders: number; total: number; paid: number; dine_in: number; takeout: number }[]; items: { item_id: string; qty: number; amount: number }[] };
export function Reports() {
  const { t, pick } = useI18n();
  const [from, setFrom] = useState(() => taipei(new Date(new Date().getTime() - 6 * 86400_000)).date);
  const [to, setTo] = useState(() => taipei(new Date()).date);
  const [data, setData] = useState<{ r: R; menu: Menu } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    Promise.all([staffCall<R>("staff_report", { p_from: from, p_to: to }), api<Menu>("/api/menu")]).then(([r, menu]) => { if (on) { setData({ r, menu }); setFailed(false); } }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [from, to]);
  const th = "px-3 py-2 text-right first:text-left font-medium", td = "px-3 py-2 text-right first:text-left tabular-nums";
  const table = (head: string[], rows: (string | number)[][]) => <div className="overflow-x-auto rounded-xl border border-line bg-white"><table className="w-full"><thead className="border-b border-line text-sub"><tr>{head.map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[0]} className="border-b border-line last:border-0">{r.map((c, i) => <td key={i} className={td}>{c}</td>)}</tr>)}</tbody></table></div>;
  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap gap-4"><label>{t("s.from")}<input type="date" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label><label>{t("s.to")}<input type="date" className="field" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label></div>
      {failed && <p role="alert" className="text-alert">{t("err.DEFAULT")}</p>}
      {!data ? <p>{t("common.loading")}</p> : !data.r.days.length ? <p>{t("s.no_sales")}</p> : <>
        <p className="text-3xl font-bold tabular-nums">{t("common.total")} {money(data.r.days.reduce((n, d) => n + d.total, 0))}</p>
        <section><h2 className="mb-2 text-xl font-bold">{t("s.by_day")}</h2>{table([t("s.day"), t("s.count"), t("s.dine_in"), t("s.takeout"), t("common.total"), t("s.paid")], data.r.days.map((d) => [d.date, d.orders, money(d.dine_in), money(d.takeout), money(d.total), money(d.paid)]))}</section>
        <section><h2 className="mb-2 text-xl font-bold">{t("s.by_item")}</h2>{table([t("s.dish"), t("s.qty"), t("s.amount")], data.r.items.map((i) => [pick(data.menu.items.find((m) => m.id === i.item_id)?.t)?.name ?? i.item_id, i.qty, money(i.amount)]))}</section></>}
    </div>
  );
}
