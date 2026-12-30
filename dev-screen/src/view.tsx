import { useCallback, useEffect, useRef, useState } from "react";
import { taipei, taipeiTime } from "@/lib/domain/hours";
import type { Menu } from "@/lib/domain/types";
import { listen, loadTables, owner, sampleCall, sampleOrder, sampleTakeout, setClock, type Table } from "./shop";
import { ERR } from "./store";

export const GUEST: [string, string][] = [["qr", "QRを読んだところ"], ["/takeout", "持ち帰りの注文"], ["/kiosk", "店頭の注文機"], ["/display", "受取番号の表示"], ["/", "お店の入口ページ"]];
export const STAFF: [string, string][] = [["orders", "注文"], ["kitchen", "厨房"], ["tables", "卓・QR"], ["menu", "メニュー"], ["checklist", "材料の確認"], ["reports", "売上"], ["settings", "設定"], ["login", "ログイン"]];
type Go = { guest?: string; staff?: string };

/** 営業日の正午など、試したい時刻を今日の近くから選ぶ */
function clockFor(kind: string, menu: Menu): number | null {
  if (kind === "now") return null;
  const s = menu.settings, day = (closed: boolean) => { for (let i = 0; i < 8; i++) { const d = taipei(new Date(Date.now() + i * 86400_000)); if ((s.closed_weekdays.includes(d.weekday) || menu.closures.includes(d.date)) === closed) return d.date; } return taipei(new Date()).date; };
  const late = new Date(Date.parse(`2000-01-01T${s.last_order_time.slice(0, 5)}:00Z`) + 5 * 60_000).toISOString().slice(11, 16);
  return Date.parse(kind === "closed" ? `${day(true)}T12:00:00+08:00` : `${day(false)}T${kind === "late" ? late : "12:00"}:00+08:00`);
}

export function View({ menu, go, active }: { menu: Menu; go: Go; active: boolean }) {
  const [mode, setMode] = useState<"both" | "guest" | "staff">("both");
  const [table, setTable] = useState(1);
  const [list, setList] = useState<Table[]>([]);
  const [kind, setKind] = useState("open");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [guest, setGuest] = useState("qr");
  const g = useRef<HTMLIFrameElement>(null), s = useRef<HTMLIFrameElement>(null);

  const load = useCallback(async () => setList(await loadTables()), []);
  useEffect(() => { const run = () => void load(); run(); return listen(run); }, [load]);
  const cur = list.find((t) => t.no === table);
  const path = guest === "qr" ? (cur ? `/q/${cur.code}` : null) : guest;
  const show = (f: React.RefObject<HTMLIFrameElement | null>, p: string) => f.current?.contentWindow?.goTo?.(p);
  // 最初の1回だけ iframe の住所で開き、以後は枠の中で移動する
  const [first, setFirst] = useState<string | null>(null);
  if (path && !first) setFirst(path);
  const code = cur?.code;
  const openGuest = useCallback((k: string, c = code) => { setGuest(k); if (k === "qr" ? c : true) show(g, k === "qr" ? `/q/${c}` : k); }, [code]);
  useEffect(() => { if (go.guest) openGuest(go.guest); if (go.staff) show(s, `/staff/${go.staff}`); }, [go]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- 別の枠(iframe)を動かすため
  const run = async (f: () => Promise<unknown>, text: string) => {
    setBusy(true); setMsg(null);
    try { await f(); setMsg({ ok: true, text }); } catch (e) { const c = (e as { code?: string }).code ?? ""; setMsg({ ok: false, text: ERR[c] ?? `できませんでした（${c || "不明"}）` }); }
    setBusy(false);
  };
  const changeClock = (k: string) => { setKind(k); setClock(clockFor(k, menu)); if (guest !== "qr") show(g, guest); };
  const at = clockFor(kind, menu);
  const seg = (on: boolean) => `min-h-11 px-4 font-medium ${on ? "bg-brand text-white" : "bg-white"}`;
  return (
    <div hidden={!active} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="見る画面" className="flex overflow-hidden rounded-lg border border-line">{([["both", "並べて見る"], ["guest", "お客様だけ"], ["staff", "店員だけ"]] as const).map(([k, l]) => <button key={k} aria-pressed={mode === k} className={seg(mode === k)} onClick={() => setMode(k)}>{l}</button>)}</div>
        <label className="flex items-center gap-2">卓<select className="field w-auto" value={table} onChange={(e) => { const n = Number(e.target.value); setTable(n); openGuest("qr", list.find((t) => t.no === n)?.code); }}>{list.map((t) => <option key={t.no} value={t.no}>{t.no}番{t.opened_at ? `（利用中 NT$${t.total}）` : "（空き）"}</option>)}</select></label>
        <label className="flex items-center gap-2">試す時刻<select className="field w-auto" value={kind} onChange={(e) => changeClock(e.target.value)}><option value="open">営業中（12:00）</option><option value="now">今の時刻</option><option value="late">ラストオーダー後</option><option value="closed">定休日</option></select></label>
        <span className="text-sm text-sub">{at ? `持ち帰りを台湾時間 ${taipei(new Date(at)).date} ${taipeiTime(new Date(at))} として動かします` : "持ち帰りを実際の台湾時間で動かします"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3">
        <b className="mr-1">すぐ試す</b>
        {cur?.opened_at ? <button className="btn" disabled={busy} onClick={() => run(() => owner("staff_close_table", { p_no: table }), `${table}番卓を会計しました。お客様の画面は、次の操作から注文できなくなります`)}>{table}番卓を会計する</button>
          : <button className="btn" disabled={busy || !cur} onClick={() => run(() => owner("staff_open_table", { p_no: table }), `${table}番卓を開始しました。お客様の画面が注文できる状態に変わります`)}>{table}番卓を開始する</button>}
        <button className="btn" disabled={busy || !cur} onClick={() => run(() => sampleOrder(table), `${table}番卓から注文しました`)}>注文を入れる</button>
        <button className="btn" disabled={busy || !cur} onClick={() => run(() => sampleOrder(table, ["a:peanut"]), `${table}番卓から、落花生アレルギーの注文をしました`)}>アレルギーありの注文</button>
        <button className="btn" disabled={busy || !cur?.opened_at} onClick={() => run(() => sampleCall(table), "お会計のお願いを送りました")}>お会計のお願い</button>
        <button className="btn" disabled={busy} onClick={() => run(sampleTakeout, "持ち帰りの注文を入れました")}>持ち帰りの注文</button>
        <button className="btn" disabled={busy} onClick={() => run(async () => { for (const n of [2, 3, 5, 6, 8]) await sampleOrder(n, n === 5 ? ["halal"] : []); }, "5卓から同時に注文が入った状態にしました")}>混雑を再現</button>
        {msg && <p role="status" className={`w-full font-medium ${msg.ok ? "text-brand" : "text-alert"}`}>{msg.text}</p>}
      </div>
      <div className={`grid gap-5 ${mode === "both" ? "xl:grid-cols-[390px_minmax(0,1fr)]" : ""}`}>
        <section hidden={mode === "staff"} className="min-w-0 space-y-2">
          <div className="flex items-center gap-2"><h2 className="shrink-0 text-lg font-bold">お客様</h2><select aria-label="お客様の画面を選ぶ" className="field" value={guest} onChange={(e) => openGuest(e.target.value)}>{GUEST.map(([k, l]) => <option key={k} value={k}>{k === "qr" ? `${table}番卓の${l}` : l}</option>)}</select><button className="btn whitespace-nowrap" onClick={() => openGuest(guest)}>読み直す</button></div>
          {first && <iframe ref={g} title="お客様の画面" className={`h-[760px] max-h-[85vh] w-full rounded-2xl border border-line bg-page ${guest === "/kiosk" || guest === "/display" ? "" : "max-w-[390px]"}`} src={`./frame.html?l=zh-TW&p=${encodeURIComponent(first)}`} />}
        </section>
        <section hidden={mode === "guest"} className="min-w-0 space-y-2">
          <div className="flex items-center gap-2"><h2 className="shrink-0 text-lg font-bold">店員</h2><button className="btn whitespace-nowrap" onClick={() => show(s, "/staff/orders")}>注文に戻る</button></div>
          <iframe ref={s} title="店員の画面" allow="autoplay" className="h-[760px] max-h-[85vh] w-full rounded-2xl border border-line bg-page" src="./frame.html?l=ja&p=/staff/orders" />
        </section>
      </div>
    </div>
  );
}
