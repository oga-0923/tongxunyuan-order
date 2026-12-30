"use client";
import type { Key } from "@/i18n";
import { money } from "@/lib/domain/cart";
import type { OrderLine } from "@/lib/domain/types";
import { useI18n } from "../i18n";

export function OrderLines({ items }: { items: OrderLine[] }) {
  const { t, pick } = useI18n();
  return <ul className="divide-y divide-line">{items.map((l) => <li key={l.id} className="py-2"><div className="flex justify-between gap-3"><span>{pick(l.names)} <strong>×{l.qty}</strong></span><span className="tabular-nums">{money(l.qty * l.unit_price)}</span></div>
    {(l.modifiers.length > 0 || l.note) && <p className="text-sm text-sub">{[...l.modifiers.map((c) => t(`mod.${c}` as Key)), l.note].filter(Boolean).join("、")}</p>}</li>)}</ul>;
}
