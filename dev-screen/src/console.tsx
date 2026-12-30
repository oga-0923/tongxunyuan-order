import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Menu } from "@/lib/domain/types";
import { Business } from "./business";
import { Check } from "./check";
import { Food } from "./food";
import { listen, openShop, setClock, shop } from "./shop";
import { store } from "./shim/headers";
import { View } from "./view";
import "./style.css";

window.shop = shop;
const TABS = [["view", "画面の確認"], ["business", "経営"], ["food", "材料とアレルギー"], ["check", "チェックリスト"]] as const;
type Tab = (typeof TABS)[number][0];
function App() {
  const [tab, setTab] = useState<Tab>("view");
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0); // 増やすと、すべての画面を開き直す
  const [go, setGo] = useState<{ guest?: string; staff?: string }>({});
  useEffect(() => {
    let on = true;
    const load = async () => { const m = await shop.menu(); if (on) setMenu(m); };
    openShop().then(async () => {
      const m = await shop.menu();
      if (on) setMenu(m);
    }).catch((e) => { console.error(e); if (on) setError(true); });
    const stop = listen(() => void load().catch(() => {}));
    return () => { on = false; stop(); };
  }, [n]);
  const open = (g: typeof go) => { setGo({ ...g }); setTab("view"); window.scrollTo(0, 0); };
  const reset = () => { if (!confirm("練習用の注文、価格、設定をすべて最初に戻します。チェックリストと経費の数字は残ります。")) return; store.set("demo_staff", "1"); setClock(null); setMenu(null); setGo({}); setN(n + 1); };
  return (
    <div className="mx-auto max-w-[1700px] px-4 pb-16">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4"><h1 className="text-2xl font-bold">瞳薰緣美食坊 <span className="whitespace-nowrap">開発者画面</span></h1><button className="btn ml-auto" onClick={reset} disabled={!menu && !error}>最初の状態に戻す</button></header>
      <p className="mb-3 rounded-lg bg-brand-soft p-3"><b>練習用です。</b>この画面の注文や変更は、お店や本番のデータには届きません。ページを読み直すと最初の状態に戻ります。</p>
      <nav aria-label="開発者メニュー" className="sticky top-0 z-20 -mx-4 mb-5 overflow-x-auto border-b border-line bg-page px-4"><ul className="flex">{TABS.map(([k, l]) => <li key={k}><button aria-current={tab === k ? "page" : undefined} className={`min-h-12 px-4 whitespace-nowrap ${tab === k ? "border-b-4 border-brand font-bold" : ""}`} onClick={() => setTab(k)}>{l}</button></li>)}</ul></nav>
      {error ? <p role="alert" className="text-lg text-alert">練習用のお店を準備できませんでした。ブラウザを新しくするか、別のブラウザで開いてください。</p>
        : !menu ? <p role="status" className="py-16 text-center text-lg">練習用のお店を準備しています…（最初は少し時間がかかります）</p>
        : <main key={n}><View menu={menu} go={go} active={tab === "view"} />{tab === "business" && <Business menu={menu} />}{tab === "food" && <Food menu={menu} open={() => open({ staff: "checklist" })} />}{tab === "check" && <Check menu={menu} open={open} />}</main>}
    </div>
  );
}
createRoot(document.getElementById("app")!).render(<App />);
