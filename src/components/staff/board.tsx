"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { money } from "@/lib/domain/cart";
import { taipeiTime } from "@/lib/domain/hours";
import type { OrderStatus } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { ConflictList, useRestrictionLabel } from "../ui";
import { useBoard, type StaffOrder } from "./shell";

export function AlertBand({ order }: { order: StaffOrder }) {
  const { t } = useI18n();
  const label = useRestrictionLabel();
  if (!order.restrictions.length) return null;
  return <div className="bg-alert px-3 py-2 text-white"><p className="text-lg font-black">⚠ {t("s.alert")}</p><p className="text-xl leading-snug font-black">{order.restrictions.map((r) => (r.code === "other" ? `${label(r.code)}：${r.note}` : label(r.code))).join("／")}</p></div>;
}

function Card({ o }: { o: StaffOrder }) {
  const { t, pick } = useI18n();
  const { act } = useBoard();
  const [busy, setBusy] = useState(false);
  const take = o.order_type === "takeout";
  const run = async (fn: string, args: Record<string, unknown>) => { setBusy(true); await act(fn, args); setBusy(false); };
  const status = (s: OrderStatus) => run("staff_set_status", { p_order: o.id, p_status: s });
  const next: Partial<Record<OrderStatus, [OrderStatus, Key]>> = take
    ? { new: ["cooking", "s.to_cooking"], cooking: ["ready", "s.to_ready"], ready: ["served", "s.to_picked"] } : { new: ["cooking", "s.to_cooking"], cooking: ["served", "s.to_served"] };
  const n = next[o.status];
  const st: Key = o.status === "served" ? (take ? "s.st_picked" : "s.st_served") : (`s.st_${o.status}` as Key);
  return (
    <article className={`overflow-hidden rounded-xl bg-white ${o.restrictions.length ? "border-4 border-alert" : o.status === "new" ? "border-2 border-brand" : "border border-line"}`}>
      <AlertBand order={o} />
      <div className="space-y-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <div><h3 className="text-2xl font-bold">{take ? `${t("s.takeout")} ${o.pickup_no}` : t("common.table", { n: o.table_no! })}</h3>
            <p className="text-sm text-sub tabular-nums">{taipeiTime(o.created_at)}</p></div>
          <div className="text-right"><span className={`rounded px-2 py-0.5 font-bold ${o.status === "new" ? "bg-ink text-white" : "bg-brand-soft"}`}>{t(st)}</span><p className="mt-1 text-sm">{t(o.payment_status === "paid" ? "s.paid" : "s.unpaid")}</p></div>
        </div>
        {take && <div className="text-sm"><p className="text-base font-bold">{o.pickup_mode === "scheduled" && o.pickup_at ? `${t("to.when")} ${taipeiTime(o.pickup_at)}` : t("to.asap")}</p><p>{o.customer_name}{o.customer_phone && `　${o.customer_phone}`}</p>
          {(o.need_bag || o.need_utensils) && <p>{[o.need_bag && t("to.bag"), o.need_utensils && t("to.utensils")].filter(Boolean).join("／")}</p>}</div>}
        {o.needs_review && <div className="flex items-center justify-between gap-2 rounded-lg bg-warn-soft p-2 text-warn"><strong>{t(take ? "s.review_phone" : "s.review")}</strong><button className="btn text-ink" disabled={busy} onClick={() => run("staff_review_order", { p_order: o.id })}>{t("s.review_ok")}</button></div>}
        <ul className="divide-y divide-line">{o.items.map((l) => <li key={l.id} className="py-2">
          <p className="flex justify-between gap-2 text-lg"><strong>{pick(l.names)}</strong><strong className="tabular-nums">×{l.qty}</strong></p>
          {l.modifiers.length > 0 && <p className="font-bold">→ {l.modifiers.map((c) => t(`mod.${c}` as Key)).join("、")}</p>}
          {l.note && <p className="font-bold">→ {l.note}</p>}
          {l.conflicts.length > 0 && <div className="mt-1 rounded border-2 border-alert bg-alert-soft p-2 font-bold text-alert">⚠ {t("s.alert_items")}<ConflictList conflicts={l.conflicts} /></div>}
        </li>)}</ul>
        <p className="flex justify-between font-bold"><span>{t("common.total")}</span><span className="tabular-nums">{money(o.total)}</span></p>
        <div className="flex flex-wrap gap-2">
          {n && <button className="btn-main flex-1" disabled={busy} onClick={() => status(n[0])}>{t(n[1])}</button>}
          {take && o.payment_status === "unpaid" && <button className="btn" disabled={busy} onClick={() => run("staff_pay_order", { p_order: o.id })}>{t("s.take_cash")}</button>}
          {o.payment_status === "unpaid" && o.status !== "served" && <button className="btn" disabled={busy} onClick={() => { if (confirm(t("s.cancel_confirm"))) void status("cancelled"); }}>{t("s.cancel_order")}</button>}
        </div>
      </div>
    </article>
  );
}

const RANK: Record<string, number> = { new: 0, cooking: 1, ready: 2, served: 3 };
export function Board() {
  const { t } = useI18n();
  const { board, act } = useBoard();
  if (!board) return <p>{t("common.loading")}</p>;
  const lane = (type: StaffOrder["order_type"]) => board.orders.filter((o) => o.order_type === type).sort((a, b) => RANK[a.status] - RANK[b.status] || a.created_at.localeCompare(b.created_at));
  return (
    <div className="space-y-5">
      {board.calls.length > 0 && <ul className="flex flex-wrap gap-2">{board.calls.map((c) => <li key={c.id} className="flex items-center gap-3 rounded-lg border-2 border-ink bg-star px-3 py-2"><strong>{t("common.table", { n: c.table_no })}：{t(`s.call_${c.kind}`)}</strong><span className="tabular-nums">{taipeiTime(c.created_at)}</span><button className="btn" onClick={() => act("staff_resolve_call", { p_id: c.id })}>{t("s.call_done")}</button></li>)}</ul>}
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        {(["dine_in", "takeout"] as const).map((type) => { const list = lane(type); return <section key={type} className={type === "takeout" ? "lg:border-l lg:border-line lg:pl-6" : ""}><h2 className="mb-3 text-xl font-bold">{t(`s.${type}`)}（{list.length}）</h2>
          {list.length ? <div className={`grid items-start gap-3 ${type === "dine_in" ? "sm:grid-cols-2 2xl:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2"}`}>{list.map((o) => <Card key={o.id} o={o} />)}</div> : <p className="text-sub">{t("s.no_orders")}</p>}</section>; })}
      </div>
    </div>
  );
}
