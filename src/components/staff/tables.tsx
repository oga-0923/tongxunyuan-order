"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { LOCALES, translate } from "@/i18n";
import { money } from "@/lib/domain/cart";
import { taipeiTime } from "@/lib/domain/hours";
import { download, qrPdf } from "@/lib/qr-pdf";
import { api } from "@/lib/client";
import type { Menu } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { Modal } from "../ui";
import { useBoard } from "./shell";

function QrImage({ url }: { url: string }) {
  const [src, set] = useState("");
  useEffect(() => { let on = true; void QRCode.toDataURL(url, { width: 480, margin: 4 }).then((d) => { if (on) set(d); }); return () => { on = false; }; }, [url]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="QR" className="mx-auto w-72" /> : <div className="mx-auto size-72" />;
}
export function Tables() {
  const { t } = useI18n();
  const { board, act } = useBoard();
  const [show, setShow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState<number | null>(null);
  if (!board) return <p>{t("common.loading")}</p>;
  const run = async (no: number, fn: string) => { setWorking(no); await act(fn, { p_no: no }); setWorking(null); };
  const origin = process.env.NEXT_PUBLIC_SITE_URL || location.origin;
  const shown = board.tables.find((x) => x.no === show);
  const scan = LOCALES.map((l) => translate(l.code, "s.scan"));
  const pdf = async (poster: boolean) => {
    setBusy(true);
    try {
      const { settings } = await api<Menu>("/api/menu");
      const pages = poster ? [{ heading: LOCALES.map((l) => translate(l.code, "s.takeout")).slice(0, 2).join(" "), url: `${origin}/takeout`, lines: scan }]
        : board.tables.map((x) => ({ heading: `${x.no}`, url: `${origin}/q/${x.code}`, lines: scan }));
      download(await qrPdf(settings.shop_name, pages), poster ? "takeout-poster.pdf" : "table-qr.pdf");
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2"><button className="btn-main" disabled={busy} onClick={() => pdf(false)}>{t("s.pdf")}</button><button className="btn" disabled={busy} onClick={() => pdf(true)}>{t("s.pdf_poster")}</button></div>
      <p className="text-sm text-sub">{t("s.pdf_warn", { url: origin })}</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{board.tables.map((x) => {
        const unserved = board.orders.some((o) => o.table_no === x.no && (o.status === "new" || o.status === "cooking"));
        return <li key={x.no} className={`space-y-2 rounded-xl border bg-white p-3 ${x.opened_at ? "border-2 border-brand" : "border-line"}`}>
          <h2 className="text-2xl font-bold">{t("common.table", { n: x.no })}</h2>
          <p>{x.opened_at ? t("s.in_use", { time: taipeiTime(x.opened_at) }) : t("s.vacant")}</p>
          {x.opened_at && <p className="text-xl font-bold tabular-nums">{money(x.total)}</p>}
          {x.opened_at ? <button className="btn w-full" disabled={working !== null} onClick={() => { if (confirm(`${unserved ? `${t("s.close_unserved")}\n` : ""}${t("s.close_confirm", { n: x.no, total: money(x.total) })}`)) void run(x.no, "staff_close_table"); }}>{t(working === x.no ? "common.loading" : "s.close")}</button>
            : <button className="btn-main w-full" disabled={working !== null} onClick={() => void run(x.no, "staff_open_table")}>{t(working === x.no ? "common.loading" : "s.open")}</button>}
          <button className="btn w-full" onClick={() => setShow(x.no)}>{t("s.qr_show")}</button></li>; })}</ul>
      {shown && <Modal title={t("common.table", { n: shown.no })} onClose={() => setShow(null)} footer={<button className="btn w-full" onClick={() => { if (confirm(t("s.qr_reissue_confirm", { n: shown.no }))) void act("staff_reissue_code", { p_no: shown.no }); }}>{t("s.qr_reissue")}</button>}>
        <QrImage url={`${origin}/q/${shown.code}`} /><p className="text-center text-sm break-all">{`${origin}/q/${shown.code}`}</p></Modal>}
    </div>
  );
}
