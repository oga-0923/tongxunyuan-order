"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { pickupOptions, taipeiTime } from "@/lib/domain/hours";
import type { Menu } from "@/lib/domain/types";
import { clearStored, useStored } from "@/lib/stored";
import { DEFAULT_LOCALE, LangSwitch, useErrorText, useI18n } from "../i18n";
import { KitchenNotice, Modal } from "../ui";
import { OrderApp, useNow, type SubmitPayload } from "./order-app";

type Form = { name: string; phone: string; mode: "asap" | "scheduled"; at: string; bag: boolean; utensils: boolean };
const EMPTY: Form = { name: "", phone: "", mode: "asap", at: "", bag: false, utensils: false };
type Placed = { pickup_no: number; token: string };

/** fixedNow はデモで時刻を固定するときだけ渡される */
export function TakeoutApp({ menu, kiosk = false, fixedNow, onPlaced }: { menu: Menu; kiosk?: boolean; fixedNow?: number; onPlaced?: (p: Placed) => void }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const router = useRouter();
  const scope = kiosk ? "kiosk" : "takeout";
  const [f, setForm] = useStored<Form>(`${scope}:form`, EMPTY, false);
  const set = (p: Partial<Form>) => setForm((c) => ({ ...c, ...p }));
  const tick = useNow(20_000);
  const clock = fixedNow ?? tick;
  const opt = useMemo(() => pickupOptions(menu.settings, menu.closures, new Date(clock)), [menu, clock]);
  const mode = !opt.asap && opt.slots.length ? "scheduled" : f.mode;
  const at = opt.slots.includes(f.at) ? f.at : "";
  const closed = !opt.asap && !opt.slots.length;
  const formError = () => {
    if (closed) return opt.reason ?? "CLOSED_DAY";
    if (!f.name.trim()) return "NAME_REQUIRED";
    if (!kiosk && !f.phone.trim()) return "PHONE_REQUIRED";
    if (f.phone.trim() && !/^\+?\d{8,15}$/.test(f.phone.replace(/[^\d+]/g, ""))) return "PHONE_INVALID";
    if (mode === "scheduled" && !at) return "INVALID_PICKUP_TIME";
    return null;
  };
  const submit = useCallback(async (p: SubmitPayload) => {
    const r = await api<Placed>("/api/takeout", { ...p, source: kiosk ? "kiosk" : "phone", name: f.name, phone: f.phone, mode, at: mode === "scheduled" ? at : null, bag: f.bag, utensils: f.utensils });
    setForm(EMPTY);
    if (onPlaced) onPlaced(r); else router.push(`/takeout/status/${r.token}`);
  }, [f, mode, at, kiosk, onPlaced, router, setForm]);
  const check = (key: "bag" | "utensils") => <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={f[key]} onChange={(e) => set({ [key]: e.target.checked })} />{t(`to.${key}`)}</label>;
  return (
    <OrderApp initialMenu={menu} scope={scope} persist={!kiosk} takeout payNote="to.pay" formError={formError} onSubmit={submit}
      title={<><p className="text-sm text-sub">{menu.settings.shop_name}</p><h1 className="text-2xl font-bold">{t("to.title")}</h1></>}
      actions={opt.reason && <p role="status" className="rounded-lg bg-warn-soft p-3 font-medium text-warn">{errText(opt.reason)}</p>}
      form={<fieldset className="space-y-3 rounded-xl border border-line p-4"><legend className="px-1 text-lg font-bold">{t("to.info")}</legend>
        <label className="block">{t("to.name")}（{t("to.required")}）<input className="field mt-1" maxLength={40} autoComplete={kiosk ? "off" : "name"} value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="block">{t("to.phone")}（{t(kiosk ? "to.optional" : "to.required")}）<input className="field mt-1" type="tel" inputMode="tel" maxLength={20} autoComplete={kiosk ? "off" : "tel"} value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <div role="radiogroup" aria-label={t("to.when")}><p>{t("to.when")}</p>
          {closed ? <p className="font-bold text-alert">{errText(opt.reason ?? "CLOSED_DAY")}</p> : <div className="mt-1 grid gap-2 sm:grid-cols-2">{(["asap", "scheduled"] as const).map((m) => <label key={m} className={`flex min-h-12 items-center gap-3 rounded-lg border border-line px-3 ${m === "asap" && !opt.asap ? "opacity-50" : ""}`}><input type="radio" name="pickup" className="size-5 accent-brand" disabled={m === "asap" ? !opt.asap : !opt.slots.length} checked={mode === m} onChange={() => set({ mode: m })} />{t(`to.${m}`)}</label>)}</div>}
          {mode === "scheduled" && !closed && <select aria-label={t("to.choose")} className="field mt-2" value={at} onChange={(e) => set({ at: e.target.value })}><option value="">{t("to.choose")}</option>{opt.slots.map((s) => <option key={s} value={s}>{taipeiTime(s)}</option>)}</select>}
        </div>
        <div>{check("bag")}{check("utensils")}<p className="text-sm text-sub">{t("to.eco")}</p></div>
        <p className="text-sm text-sub">{t("to.privacy", { n: menu.settings.retention_days })}</p></fieldset>} />
  );
}

const IDLE = 60, WARN = 15, DONE = 25;
export function KioskApp({ menu, fixedNow }: { menu: Menu; fixedNow?: number }) {
  const { t, setLocale } = useI18n();
  const [stage, setStage] = useState<"start" | "order" | Placed>("start");
  const [left, setLeft] = useState(IDLE);
  const reset = useCallback(() => { clearStored("kiosk:"); setLocale(DEFAULT_LOCALE); setStage("start"); }, [setLocale]);
  const placed = typeof stage === "object" ? stage : null;
  const go = (s: typeof stage) => { setStage(s); setLeft(typeof s === "object" ? DONE : IDLE); };

  useEffect(() => {
    if (stage === "start") return;
    let n = placed ? DONE : IDLE;
    const id = setInterval(() => { n -= 1; setLeft(n); if (n <= 0) reset(); }, 1000);
    const touch = () => { if (!placed && n > 0) { n = IDLE; setLeft(n); } };
    const events = ["pointerdown", "keydown", "scroll", "input"] as const;
    events.forEach((e) => document.addEventListener(e, touch, { capture: true, passive: true }));
    return () => { clearInterval(id); events.forEach((e) => document.removeEventListener(e, touch, { capture: true })); };
  }, [stage, placed, reset]);

  if (stage === "start") return (
    <div className="flex min-h-dvh flex-col gap-6 p-6">
      <div className="flex justify-between"><button className="btn" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}>{t("kiosk.fullscreen")}</button><LangSwitch /></div>
      <button onClick={() => go("order")} className="flex flex-1 flex-col items-center justify-center gap-6 rounded-3xl bg-brand p-6 text-white">
        <span className="text-5xl font-bold sm:text-7xl">{menu.settings.shop_name}</span><span className="text-2xl">{t("to.title")}</span><span className="rounded-xl bg-white px-8 py-5 text-2xl font-bold text-brand">{t("kiosk.start")}</span></button>
      <KitchenNotice />
    </div>);
  if (placed) return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-3xl font-bold">{t("order.done")}</h1><p className="text-xl">{t("to.number")}</p>
      <p className="text-[9rem] leading-none font-black text-brand tabular-nums">{placed.pickup_no}</p>
      <p className="text-xl">{t("to.done")}</p><p className="text-xl font-bold">{t("to.pay")}</p>
      <button className="btn-main px-12 text-xl" onClick={reset}>{t("to.reset")}</button><p className="text-sub">{t("to.reset_in", { n: left })}</p><KitchenNotice />
    </main>);
  return <><TakeoutApp menu={menu} kiosk fixedNow={fixedNow} onPlaced={go} />
    {left <= WARN && <Modal title={t("kiosk.idle")} onClose={() => {}} footer={<button className="btn-main w-full text-lg">{t("kiosk.continue")}</button>}><p className="py-6 text-center text-xl">{t("to.reset_in", { n: left })}</p></Modal>}</>;
}
export function KioskSetup() { const { t } = useI18n(); return <main className="mx-auto max-w-xl space-y-4 p-6"><LangSwitch /><h1 className="text-xl font-bold">{t("kiosk.setup")}</h1><KitchenNotice /></main>; }
