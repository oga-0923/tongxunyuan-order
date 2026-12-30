"use client";
import type { Key } from "@/i18n";
import type { OrderLine } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { ConflictList } from "../ui";
import { AlertBand } from "./board";
import { useBoard, type StaffOrder } from "./shell";

export function Kitchen() {
  const { t, pick } = useI18n();
  const { board } = useBoard();
  if (!board) return <p>{t("common.loading")}</p>;
  const orders = board.orders.filter((o) => o.status === "new" || o.status === "cooking");
  const where = (o: StaffOrder) => (o.order_type === "takeout" ? `${t("s.takeout")} ${o.pickup_no}` : t("common.table", { n: o.table_no! }));
  const groups = new Map<string, { total: number; rows: { o: StaffOrder; l: OrderLine }[] }>();
  for (const o of orders) for (const l of o.items) { const g = groups.get(l.item_id) ?? { total: 0, rows: [] }; g.total += l.qty; g.rows.push({ o, l }); groups.set(l.item_id, g); }
  const alerts = orders.filter((o) => o.restrictions.length);
  return (
    <div className="space-y-5"><h1 className="text-xl font-bold">{t("s.kitchen_lead")}</h1>
      {alerts.length > 0 && <div className="grid gap-3 md:grid-cols-2">{alerts.map((o) => <div key={o.id} className="overflow-hidden rounded-xl border-4 border-alert bg-white"><p className="px-3 py-1 text-xl font-black">{where(o)}</p><AlertBand order={o} /></div>)}</div>}
      {!groups.size && <p className="text-sub">{t("s.no_orders")}</p>}
      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">{[...groups].map(([id, g]) => <section key={id} className="rounded-xl border border-line bg-white p-3">
        <h2 className="flex items-baseline justify-between gap-3 text-2xl font-bold"><span>{pick(g.rows[0].l.names)}</span><span className="text-4xl tabular-nums">×{g.total}</span></h2>
        <ul className="mt-2 divide-y divide-line">{g.rows.map(({ o, l }) => <li key={l.id} className={`py-1.5 ${o.restrictions.length ? "-mx-3 border-l-8 border-alert bg-alert-soft px-3" : ""}`}>
          <p className="flex justify-between"><span>{o.restrictions.length > 0 && <strong className="text-alert">⚠ {t("s.alert")}　</strong>}<strong className="whitespace-nowrap">{where(o)}</strong></span><strong className="tabular-nums">×{l.qty}</strong></p>
          {(l.modifiers.length > 0 || l.note) && <p className="font-bold">→ {[...l.modifiers.map((c) => t(`mod.${c}` as Key)), l.note].filter(Boolean).join("、")}</p>}
          {l.conflicts.length > 0 && <div className="font-bold text-alert"><ConflictList conflicts={l.conflicts} /></div>}</li>)}</ul></section>)}</div>
    </div>
  );
}
