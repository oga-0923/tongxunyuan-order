"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { api, usePoll } from "@/lib/client";
import { go } from "@/lib/nav";
import type { Menu, Settings } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { useBoard } from "./shell";
import { useLoad } from "./use-load";

function Form({ s, closures, refresh }: { s: Settings; closures: string[]; refresh: () => Promise<void> }) {
  const { t } = useI18n();
  const { act } = useBoard();
  const [v, setV] = useState({ ...s, open_time: s.open_time.slice(0, 5), close_time: s.close_time.slice(0, 5), last_order_time: s.last_order_time.slice(0, 5) });
  const [saved, setSaved] = useState(false);
  const [date, setDate] = useState("");
  const set = (p: Partial<Settings>) => { setV({ ...v, ...p }); setSaved(false); };
  const time = (k: "open_time" | "last_order_time" | "close_time", l: Key) => <label>{t(l)}<input type="time" required className="field mt-1" value={v[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>;
  const num = (k: "slot_minutes" | "min_lead_minutes" | "retention_days", l: Key, min: number, max: number) => <label>{t(l)}<input type="number" required min={min} max={max} className="field mt-1" value={v[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>;
  const flag = (k: "show_image_notice" | "takeout_enabled", l: Key) => <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={v[k]} onChange={(e) => set({ [k]: e.target.checked })} />{t(l)}</label>;
  const closure = async (d: string, on: boolean) => { await act("staff_set_closure", { p_date: d, p_closed: on }); await refresh(); };
  return (
    <div className="max-w-2xl space-y-8">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const ok = await act("staff_update_settings", { p_patch: v }); setSaved(ok); if (ok) await refresh(); }}>
        <label className="block">{t("s.shop_name")}<input required className="field mt-1" maxLength={60} value={v.shop_name} onChange={(e) => set({ shop_name: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-3">{time("open_time", "s.open_time")}{time("last_order_time", "s.last_order")}{time("close_time", "s.close_time")}</div>
        <fieldset><legend>{t("s.closed_days")}</legend><div className="mt-1 flex flex-wrap gap-2">{[0, 1, 2, 3, 4, 5, 6].map((d) => { const on = v.closed_weekdays.includes(d); return <button type="button" key={d} aria-pressed={on} className={`btn ${on ? "border-brand bg-brand font-bold text-white" : ""}`} onClick={() => set({ closed_weekdays: on ? v.closed_weekdays.filter((x) => x !== d) : [...v.closed_weekdays, d] })}>{t(`wd.${d}` as Key)}</button>; })}</div></fieldset>
        <div className="grid items-end gap-3 sm:grid-cols-3">{num("min_lead_minutes", "s.lead_time", 0, 240)}{num("slot_minutes", "s.slot", 5, 60)}{num("retention_days", "s.retention", 1, 365)}</div>
        {flag("takeout_enabled", "s.takeout_on")}{flag("show_image_notice", "s.image_notice")}
        <button className="btn-main">{t("common.save")}</button>{saved && <span role="status" className="ml-3 font-medium text-brand">{t("common.saved")}</span>}
      </form>
      <section><h2 className="mb-2 text-lg font-bold">{t("s.closures")}</h2><ul className="space-y-2">{closures.map((d) => <li key={d} className="flex items-center gap-3"><span className="tabular-nums">{d}</span><button className="btn" onClick={() => closure(d, false)}>{t("cart.remove")}</button></li>)}</ul>
        <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (date) { await closure(date, true); setDate(""); } }}><input aria-label={t("s.closures")} type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /><button className="btn">{t("s.add")}</button></form></section>
      <section className="space-y-2"><a className="btn" href="/display" target="_blank" rel="noreferrer">{t("s.display")}</a><br /><button className="btn" onClick={async () => { await api("/api/staff/kiosk", {}); go("/kiosk"); }}>{t("s.kiosk")}</button><p className="text-sm text-sub">{t("s.kiosk_note")}</p></section>
    </div>
  );
}
export function SettingsForm() {
  const { t } = useI18n();
  const { data, refresh } = usePoll<Menu | null>(() => api<Menu>("/api/menu"), 120_000, null);
  useLoad(refresh);
  return data ? <Form s={data.settings} closures={data.closures} refresh={refresh} /> : <p>{t("common.loading")}</p>;
}
