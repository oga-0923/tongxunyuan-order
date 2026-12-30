import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { HomeView } from "@/components/home";
import { I18nProvider } from "@/components/i18n";
import { TableApp, TableBrowse, TableClosed, TableHistory, type SessionOrders } from "@/components/order/table-app";
import { KioskApp, TakeoutApp } from "@/components/order/takeout-app";
import { PickupDisplay, TakeoutStatus, type TakeoutStatusData } from "@/components/order/takeout-status";
import { Board } from "@/components/staff/board";
import { Checklist } from "@/components/staff/checklist";
import { Kitchen } from "@/components/staff/kitchen";
import { LoginForm } from "@/components/staff/login";
import { MenuEditor } from "@/components/staff/menu";
import { Reports } from "@/components/staff/reports";
import { SettingsForm } from "@/components/staff/settings";
import { StaffShell } from "@/components/staff/shell";
import { Tables } from "@/components/staff/tables";
import { toLocale } from "@/i18n";
import { navigate, useLocation } from "./shim/router";
import type { Shop } from "./shop";
import "./style.css";

declare global { interface Window { shop?: Shop; goTo?: (p: string) => void } }
const shop = window.parent !== window ? window.parent.shop : undefined;
const STAFF: Record<string, () => ReactNode> = { orders: () => <Board />, kitchen: () => <Kitchen />, tables: () => <Tables />, menu: () => <MenuEditor />, checklist: () => <Checklist />, reports: () => <Reports />, settings: () => <SettingsForm /> };

/** src/app の各 page.tsx と同じ振り分け */
async function load(path: string, s: Shop): Promise<ReactNode | { to: string }> {
  const [, a, b, c] = path.split("/");
  if (a === "staff") {
    if (b === "login") return <LoginForm demo />;
    if (!(await s.isStaff())) return { to: "/staff/login" };
    return STAFF[b] ? <StaffShell demo>{STAFF[b]()}</StaffShell> : { to: "/staff/orders" };
  }
  const menu = await s.menu(), closed = <TableClosed shop={menu.settings.shop_name} />;
  if (a === "q") {
    const r = await s.rpc<{ table_no: number; token: string | null } | null>("resolve_table_code", { p_code: b });
    return r?.token ? { to: `/t/${r.token}` } : r ? <TableBrowse menu={menu} code={b} tableNo={r.table_no} /> : closed;
  }
  if (a === "t") {
    const r = await s.rpc<{ table_no: number } | null>("get_table_session", { p_token: b });
    if (!r) return closed;
    return c === "orders" ? <TableHistory token={b} initial={await s.rpc<SessionOrders>("get_session_orders", { p_token: b })} /> : <TableApp menu={menu} token={b} tableNo={r.table_no} />;
  }
  if (a === "takeout" && b === "status") {
    const d = await s.rpc<TakeoutStatusData | null>("get_takeout_status", { p_token: c });
    return d ? <TakeoutStatus token={c} initial={d} /> : closed;
  }
  if (a === "takeout") return <TakeoutApp menu={menu} fixedNow={s.clock()} />;
  if (a === "kiosk") return <KioskApp menu={menu} fixedNow={s.clock()} />;
  if (a === "display") return <PickupDisplay initial={await s.rpc("get_pickup_display", { p_now: s.clock() ? new Date(s.clock()!).toISOString() : undefined })} shop={menu.settings.shop_name} />;
  return <HomeView settings={menu.settings} />;
}
function Screen({ s }: { s: Shop }) {
  const at = useLocation();
  const [view, setView] = useState<{ key: number; node: ReactNode } | null>(null);
  useEffect(() => {
    let on = true;
    load(at.path, s).then((r) => { if (!on) return; if (r && typeof r === "object" && "to" in r) navigate(r.to); else setView({ key: at.n, node: r as ReactNode }); },
      (e) => { console.error(e); if (on) setView({ key: at.n, node: <p className="p-6">この画面を開けませんでした。上の「最初の状態に戻す」を押してください。</p> }); });
    return () => { on = false; };
  }, [at, s]);
  return view && <div key={at.path.startsWith("/staff/") ? "staff" : view.key}>{view.node}</div>;
}

const root = createRoot(document.getElementById("app")!);
if (!shop) root.render(<p style={{ padding: 24 }}>この画面は<a href="./index.html">開発者画面</a>の中で動きます。</p>);
else {
  const real = window.fetch.bind(window);
  window.fetch = (url, init) => (typeof url === "string" && url.startsWith("/api/") ? shop.fetch(url, init) : real(url, init));
  window.goTo = navigate;
  // 変更の合図を受けたら、各画面の定期取得をすぐに1回動かす
  const stop = shop.listen(() => document.dispatchEvent(new Event("visibilitychange")));
  window.addEventListener("pagehide", stop);
  document.addEventListener("click", (e) => { const a = (e.target as Element).closest?.("a[href^='/']"); if (a && !e.defaultPrevented) { e.preventDefault(); navigate(a.getAttribute("href")!); } });
  const lang = toLocale(new URLSearchParams(window.location.search).get("l") ?? undefined);
  document.documentElement.lang = lang;
  root.render(<I18nProvider initial={lang}><Screen s={shop} /></I18nProvider>);
}
