"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { api, errorCode, staffCall, usePoll } from "@/lib/client";
import { go } from "@/lib/nav";
import type { OrderLine, OrderStatus, Restriction } from "@/lib/domain/types";
import { LangSwitch, useErrorText, useI18n } from "../i18n";
import { KitchenNotice } from "../ui";

export type StaffOrder = {
  id: string; order_type: "dine_in" | "takeout"; source: string; table_no: number | null; pickup_no: number | null; status: OrderStatus; payment_status: "paid" | "unpaid";
  customer_name: string | null; customer_phone: string | null; pickup_mode: string | null; pickup_at: string | null; need_bag: boolean; need_utensils: boolean; needs_review: boolean;
  total: number; created_at: string; note: string; items: OrderLine[]; restrictions: Restriction[];
};
export type BoardData = {
  tables: { no: number; code: string; opened_at: string | null; total: number }[];
  calls: { id: string; table_no: number; kind: "staff" | "bill"; created_at: string }[]; orders: StaffOrder[];
};
type Ctx = { board: BoardData | null; error: string | null; act: (fn: string, args: Record<string, unknown>) => Promise<boolean>; refresh: () => Promise<void> };
const BoardCtx = createContext<Ctx>({ board: null, error: null, act: async () => false, refresh: async () => {} });
export const useBoard = () => useContext(BoardCtx);

function chime(ctx: AudioContext) {
  [880, 1175, 1568].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.22;
    o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.42);
  });
}

export function StaffShell({ children, demo }: { children: React.ReactNode; demo: boolean }) {
  const { t } = useI18n();
  const errText = useErrorText();
  const path = usePathname();
  const [live, setLive] = useState(false);
  const { data: board, error, refresh } = usePoll<BoardData | null>(() => staffCall<BoardData>("staff_board"), live ? 30_000 : 5_000, null);
  const [failed, setFailed] = useState<string | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const [sound, setSound] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  // Realtime は「変わった」という合図にだけ使い、内容は必ず取り直す。取りこぼしがあっても定期取得で追いつく
  useEffect(() => {
    void refresh();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (demo || !url || !key) return;
    const db = createBrowserClient(url, key);
    let gone = false;
    const ch = db.channel("staff-board");
    for (const table of ["orders", "service_calls", "table_sessions"]) ch.on("postgres_changes", { event: "*", schema: "public", table }, () => void refresh());
    void db.auth.getSession().then(async ({ data }) => {
      await db.realtime.setAuth(data.session?.access_token);
      if (!gone) ch.subscribe((s) => { setLive(s === "SUBSCRIBED"); if (s === "SUBSCRIBED") void refresh(); });
    });
    return () => { gone = true; void db.removeChannel(ch); };
  }, [demo, refresh]);

  useEffect(() => {
    if (!board) return;
    const ids = [...board.orders.filter((o) => o.status === "new").map((o) => o.id), ...board.calls.map((c) => c.id)];
    const fresh = seen.current && ids.some((i) => !seen.current!.has(i));
    seen.current = new Set([...(seen.current ?? []), ...ids]);
    if (fresh && audio.current) chime(audio.current);
  }, [board]);
  // 未対応の新規注文が残っている間は30秒ごとに鳴らし続ける
  const waiting = !!board?.orders.some((o) => o.status === "new");
  useEffect(() => {
    if (!sound || !waiting) return;
    const id = setInterval(() => audio.current && chime(audio.current), 30_000);
    return () => clearInterval(id);
  }, [sound, waiting]);

  const act = useCallback(async (fn: string, args: Record<string, unknown>) => {
    try { await staffCall(fn, args); setFailed(null); await refresh(); return true; } catch (e) { setFailed(errorCode(e)); await refresh(); return false; }
  }, [refresh]);
  const value = useMemo(() => ({ board, error, act, refresh }), [board, error, act, refresh]);
  const news = board?.orders.filter((o) => o.status === "new").length ?? 0;
  const nav = ["orders", "kitchen", "tables", "menu", "checklist", "reports", "settings"] as const;
  return (
    <BoardCtx.Provider value={value}>
      <div className="mx-auto min-h-dvh max-w-[1600px] px-4 pb-10">
        <header className="flex flex-wrap items-center gap-2 py-3">
          {sound ? <span className="rounded-lg bg-brand-soft px-3 py-2 font-medium">{t("s.sound_ok")}</span>
            : <button className="btn-main" onClick={() => { audio.current ??= new AudioContext(); void audio.current.resume(); chime(audio.current); setSound(true); }}>{t("s.sound_on")}</button>}
          {!demo && <span className={`rounded-lg px-3 py-2 text-sm ${live ? "bg-brand-soft" : "bg-warn-soft font-bold text-warn"}`}>{t(live ? "s.live" : "s.offline")}</span>}
          <span className="ml-auto" /><LangSwitch />
          <button className="btn" onClick={async () => { await api("/api/staff/session", { action: "logout" }).catch(() => {}); go("/staff/login"); }}>{t("s.logout")}</button>
        </header>
        <nav aria-label={t("s.nav")} className="overflow-x-auto border-b border-line"><ul className="flex">{nav.map((n) => { const on = path === `/staff/${n}`; return <li key={n}><Link href={`/staff/${n}`} aria-current={on ? "page" : undefined} className={`flex min-h-12 items-center gap-2 px-4 whitespace-nowrap ${on ? "border-b-4 border-brand font-bold" : ""}`}>{t(`s.${n}`)}{n === "orders" && news > 0 && <span className="rounded-full bg-ink px-2 text-sm text-white">{news}</span>}</Link></li>; })}</ul></nav>
        {demo && <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">{t("s.demo")}</p>}
        {error && <p role="alert" className="mt-3 rounded-lg bg-alert p-3 text-lg font-bold text-white">{t("s.stale")}（{errText(error)}）</p>}
        {failed && <p role="alert" className="mt-3 rounded-lg bg-alert-soft p-3 font-medium text-alert">{errText(failed)}</p>}
        <main className="py-4">{children}</main>
        <KitchenNotice />
      </div>
    </BoardCtx.Provider>
  );
}
