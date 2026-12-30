"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errorCode, usePoll } from "@/lib/client";
import { money } from "@/lib/domain/cart";
import type { Menu, OrderLine, OrderStatus } from "@/lib/domain/types";
import { handOver } from "@/lib/stored";
import { LangSwitch, useErrorText, useI18n } from "../i18n";
import { KitchenNotice, Modal } from "../ui";
import { OrderApp, type SubmitPayload } from "./order-app";
import { OrderLines } from "./order-list";

function CallButtons({ token, onSent }: { token: string; onSent?: () => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const call = async (kind: "staff" | "bill") => {
    try { await api(`/api/t/${token}/calls`, { kind }); setMsg({ ok: true, text: t(`call.sent_${kind}`) }); onSent?.(); }
    catch (e) { setMsg({ ok: false, text: errText(errorCode(e)) }); }
  };
  return <div><div className="grid grid-cols-2 gap-2"><button className="btn" onClick={() => call("staff")}>{t("call.staff")}</button><button className="btn" onClick={() => call("bill")}>{t("call.bill")}</button></div>
    <p role="status" className={`${msg ? "mt-2 rounded-lg p-2 font-medium" : ""} ${msg?.ok ? "bg-brand-soft" : "bg-alert-soft text-alert"}`}>{msg?.text}</p></div>;
}

export function TableApp({ menu, token, tableNo }: { menu: Menu; token: string; tableNo: number }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const submit = useCallback(async (p: SubmitPayload) => { await api(`/api/t/${token}/orders`, p); setDone(true); }, [token]);
  return <>
    <OrderApp initialMenu={menu} scope={`t:${token}`} persist payNote="cart.pay" onSubmit={submit}
      title={<><p className="text-sm text-sub">{menu.settings.shop_name}</p><h1 className="text-2xl font-bold">{t("common.table", { n: tableNo })}</h1></>}
      actions={<><Link className="btn w-full" href={`/t/${token}/orders`}>{t("order.history")}</Link><CallButtons token={token} /></>} />
    {done && <Modal title={t("order.done")} onClose={() => setDone(false)} footer={<div className="grid gap-2 sm:grid-cols-2"><button className="btn-main" onClick={() => setDone(false)}>{t("order.more")}</button><Link className="btn" href={`/t/${token}/orders`}>{t("order.history")}</Link></div>}><p className="py-4 text-lg">{t("order.done_lead")}</p></Modal>}
  </>;
}

export type SessionOrders = { table_no: number; total: number; calls: string[]; orders: { id: string; status: OrderStatus; total: number; created_at: string; items: OrderLine[] }[] };
export function TableHistory({ token, initial }: { token: string; initial: SessionOrders }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const { data, error, refresh } = usePoll(() => api<SessionOrders>(`/api/t/${token}/orders`), 5000, initial);
  return (
    <div className="mx-auto min-h-dvh max-w-2xl space-y-4 px-4 py-4">
      <header className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm text-sub">{t("common.table", { n: data.table_no })}</p><h1 className="text-2xl font-bold">{t("order.history")}</h1></div><LangSwitch /></header>
      {error && <p role="alert" className="rounded-lg bg-alert-soft p-3 text-alert">{errText(error)}</p>}
      {!data.orders.length && <p className="py-8 text-center">{t("order.history_empty")}</p>}
      {data.orders.map((o, i) => <section key={o.id} className="rounded-xl border border-line bg-white p-4"><div className="flex justify-between"><h2 className="font-bold">{t("order.nth", { n: i + 1 })}</h2><span className="rounded bg-brand-soft px-2 font-bold">{t(`status.${o.status}`)}</span></div><OrderLines items={o.items} /></section>)}
      <p className="flex justify-between text-xl font-bold"><span>{t("order.table_total")}</span><span className="tabular-nums">{money(data.total)}</span></p>
      <p>{t("cart.pay")}</p>
      <Link className="btn-main w-full" href={`/t/${token}`}>{t("order.more")}</Link>
      <CallButtons token={token} onSent={refresh} />
      <KitchenNotice />
    </div>
  );
}
const noSubmit = async () => {};
/** 受付前に QR を読んだお客様用。メニューと食事制限は見られ、店員が卓を開始すると自動で注文画面に変わる */
export function TableBrowse({ menu, code, tableNo }: { menu: Menu; code: string; tableNo: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const { data } = usePoll<{ token: string | null }>(() => api(`/api/q/${code}`), 4000, { token: null });
  useEffect(() => { 
    if (!data.token) return;
    handOver(`q:${code}:filter`, `t:${data.token}:filter`); // 受付前に選んだアレルギー・食事制限を注文画面へ渡す
    router.replace(`/t/${data.token}`);
  }, [data.token, code, router]);
  return <OrderApp initialMenu={menu} scope={`q:${code}`} persist={false} browseOnly payNote="cart.pay" onSubmit={noSubmit}
    title={<><p className="text-sm text-sub">{menu.settings.shop_name}</p><h1 className="text-2xl font-bold">{t("common.table", { n: tableNo })}</h1></>}
    actions={<p role="status" className="rounded-xl bg-brand-soft p-4 text-lg font-medium">{t("browse.notice")}</p>} />;
}
export function TableClosed({ shop }: { shop: string }) {
  const { t } = useI18n();
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-8"><div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{shop}</p><LangSwitch /></div><h1 className="text-2xl font-bold">{t("closed.title")}</h1><p className="text-lg">{t("closed.lead")}</p><KitchenNotice /></main>;
}
