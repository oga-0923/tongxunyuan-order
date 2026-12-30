"use client";
import Link from "next/link";
import { api, usePoll } from "@/lib/client";
import { money } from "@/lib/domain/cart";
import { taipeiTime } from "@/lib/domain/hours";
import type { OrderLine, OrderStatus } from "@/lib/domain/types";
import { LangSwitch, useErrorText, useI18n } from "../i18n";
import { KitchenNotice } from "../ui";
import { OrderLines } from "./order-list";

export type TakeoutStatusData = { pickup_no: number; status: OrderStatus; total: number; pickup_mode: string; pickup_at: string | null; items: OrderLine[] };
export function TakeoutStatus({ token, initial }: { token: string; initial: TakeoutStatusData }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const { data: o, error } = usePoll(() => api<TakeoutStatusData>(`/api/takeout/${token}`), 5000, initial);
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-5">
      <div className="flex justify-end"><LangSwitch /></div>
      <section className={`rounded-2xl p-6 text-center ${o.status === "ready" ? "bg-star" : "border border-line bg-white"}`}><h1 className="text-lg font-bold">{t("to.number")}</h1><p className="text-8xl font-black tabular-nums">{o.pickup_no}</p>
        <p role="status" className="mt-3 text-2xl font-bold">{t(o.status === "served" ? "to.picked" : `status.${o.status}`)}</p><p>{o.pickup_at ? `${t("to.when")} ${taipeiTime(o.pickup_at)}` : t("to.asap")}</p></section>
      {error && <p role="alert" className="rounded-lg bg-alert-soft p-3 text-alert">{errText(error)}</p>}
      <p>{t("to.done")}</p><p className="font-bold">{t("to.pay")}</p><p>{t("to.status_link")}</p>
      <section className="rounded-xl border border-line bg-white p-4"><OrderLines items={o.items} /><p className="flex justify-between border-t border-line pt-2 text-lg font-bold"><span>{t("common.total")}</span><span>{money(o.total)}</span></p></section>
      <Link href="/takeout" className="btn w-full">{t("order.more")}</Link><KitchenNotice />
    </main>
  );
}
type D = { ready: number[]; cooking: number[] };
export function PickupDisplay({ initial, shop }: { initial: D; shop: string }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const { data, error } = usePoll(() => api<D>("/api/display"), 3000, initial);
  return (
    <main className="flex min-h-dvh flex-col gap-4 p-6">
      <div className="flex items-center justify-between"><h1 className="text-3xl font-bold">{shop}</h1><LangSwitch /></div>
      {error && <p role="alert" className="rounded-lg bg-alert p-3 text-xl font-bold text-white">{t("s.stale")}（{errText(error)}）</p>}
      <div className="grid flex-1 gap-5 md:grid-cols-[2fr_1fr]">
        <section className="rounded-2xl bg-brand p-6 text-white" aria-live="polite"><h2 className="text-4xl font-bold">{t("display.ready")}</h2>
          {data.ready.length ? <ul className="mt-6 flex flex-wrap gap-6">{data.ready.map((n) => <li key={n} className="min-w-48 rounded-2xl bg-star px-6 py-4 text-center text-[7rem] leading-none font-black text-ink tabular-nums">{n}</li>)}</ul> : <p className="mt-6 text-2xl">{t("display.none")}</p>}</section>
        <section className="rounded-2xl border border-line bg-white p-6"><h2 className="text-3xl font-bold">{t("display.cooking")}</h2><ul className="mt-6 flex flex-wrap gap-x-8 gap-y-4 text-6xl font-bold text-sub tabular-nums">{data.cooking.map((n) => <li key={n}>{n}</li>)}</ul></section>
      </div><KitchenNotice />
    </main>
  );
}
