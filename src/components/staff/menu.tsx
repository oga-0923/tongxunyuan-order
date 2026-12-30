"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { api, ApiError, errorCode, staffCall, usePoll } from "@/lib/client";
import type { Menu, MenuItem } from "@/lib/domain/types";
import { useErrorText, useI18n } from "../i18n";
import { useLoad } from "./use-load";

/** 送信前に端末で縮小する。スマホの大きな写真でも Vercel の本文上限(4.5MB)に収まる */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(new Error("blob"))), "image/jpeg", 0.88));
}
function Row({ m, refresh }: { m: MenuItem; refresh: () => Promise<void> }) {
  const { t, pick } = useI18n();
  const errText = useErrorText();
  const [price, setPrice] = useState(String(m.price));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, fail?: string) => { setBusy(true); try { await f(); await refresh(); setMsg({ ok: true, text: t("common.saved") }); } catch (e) { setMsg({ ok: false, text: fail ?? errText(errorCode(e)) }); } setBusy(false); };
  const patch = (p_patch: Record<string, unknown>) => run(() => staffCall("staff_update_item", { p_id: m.id, p_patch }));
  const upload = (file: File) => run(async () => {
    const res = await fetch(`/api/staff/photo?item=${m.id}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: await shrink(file) });
    if (!res.ok) throw new ApiError("BAD_IMAGE");
  }, t("s.photo_fail"));
  const valid = /^\d+$/.test(price) && Number(price) <= 10000;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={m.image} alt="" className="size-20 rounded-lg object-cover" />
      <div className="min-w-40 flex-1"><strong className="text-lg">{pick(m.t)?.name}</strong><p role="status" className={`text-sm ${msg?.ok ? "text-brand" : "text-alert"}`}>{msg?.text}</p></div>
      <button disabled={busy} aria-pressed={m.is_sold_out} onClick={() => patch({ is_sold_out: !m.is_sold_out })} className={`btn min-w-28 font-bold ${m.is_sold_out ? "border-ink bg-ink text-white" : ""}`}>{t(m.is_sold_out ? "menu.sold_out" : "s.on_sale")}</button>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" disabled={busy} checked={m.takeout_allowed} onChange={(e) => patch({ takeout_allowed: e.target.checked })} />{t("s.takeout_ok")}</label>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) void patch({ price: Number(price) }); }}><label className="flex items-center gap-2">{t("s.price")} NT$<input className="field w-24!" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></label><button className="btn" disabled={busy || !valid || Number(price) === m.price}>{t("common.save")}</button></form>
      <label className="btn cursor-pointer focus-within:outline-3">{t("s.photo")}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label>
      {m.isPhoto && <button className="btn" disabled={busy} onClick={() => patch({ image_path: null })}>{t("s.photo_reset")}</button>}
    </li>);
}
export function MenuEditor() {
  const { t } = useI18n();
  const { data: menu, refresh } = usePoll<Menu | null>(() => api<Menu>("/api/menu"), 60_000, null);
  useLoad(refresh);
  if (!menu) return <p>{t("common.loading")}</p>;
  return <div className="space-y-6">{menu.categories.map((c) => <section key={c}><h2 className="mb-2 text-xl font-bold">{t(`cat.${c}` as Key)}</h2><ul className="space-y-2">{menu.items.filter((m) => m.category_id === c).map((m) => <Row key={m.id} m={m} refresh={refresh} />)}</ul></section>)}</div>;
}
