"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { go } from "@/lib/nav";
import { LangSwitch, useI18n } from "../i18n";

export function LoginForm({ demo }: { demo: boolean }) {
  const { t } = useI18n();
  const [fail, setFail] = useState(false);
  const [busy, setBusy] = useState(false);
  const login = async (body: Record<string, unknown>) => {
    setBusy(true); setFail(false);
    try { await api("/api/staff/session", { action: "login", ...body }); go("/staff/orders"); } catch { setFail(true); setBusy(false); }
  };
  return (
    <main className="mx-auto max-w-md space-y-5 px-4 py-10">
      <div className="flex justify-end"><LangSwitch /></div>
      <h1 className="text-2xl font-bold">{t("s.login")}</h1>
      {demo ? <><p className="rounded-lg bg-warn-soft p-3 text-warn">{t("s.demo")}</p><button className="btn-main w-full" disabled={busy} onClick={() => login({})}>{t("s.demo_btn")}</button></> : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void login({ email: f.get("email"), password: f.get("password") }); }}>
          <label className="block">{t("s.email")}<input className="field mt-1" name="email" type="email" autoComplete="username" required /></label>
          <label className="block">{t("s.password")}<input className="field mt-1" name="password" type="password" autoComplete="current-password" required /></label>
          {fail && <p role="alert" className="font-medium text-alert">{t("s.login_fail")}</p>}
          <button className="btn-main w-full" disabled={busy}>{t("s.login_btn")}</button>
        </form>)}
    </main>
  );
}
