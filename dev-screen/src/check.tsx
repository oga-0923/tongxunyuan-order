import { useState } from "react";
import type { Menu } from "@/lib/domain/types";
import { useSaved } from "./store";
import { GUEST, STAFF } from "./view";

type Go = { guest?: string; staff?: string };
const TODO: [string, [string, string][]][] = [
  ["お店に確かめること", [["price", "28品の品名と価格が、いまのお店と合っている"], ["name", "店名の漢字と、お客様に見せる表記を決めた"], ["hours", "営業時間、ラストオーダー、定休日が合っている"], ["food", "材料の質問27問に、店主が答えた"], ["muslim", "ハラール認証がないことの説明文を、店主が了承した"], ["photo", "料理の写真を用意するか、仮の絵のまま始めるか決めた"], ["cancel", "取り消しや返金のときに、誰が何をするか決めた"]]],
  ["お金と責任", [["contract", "Vercel と Supabase の契約と支払いを、誰の名義にするか決めた"], ["fee", "導入費、月額、直しの範囲を店主と合意した"], ["tax", "領収書や統一發票の扱いを、店主か税務の専門家に確かめた"], ["privacy", "名前と電話番号を残す日数（いまは30日）を了承してもらった"], ["trouble", "動かないときの連絡先と、紙の注文票に戻す手順を渡した"]]],
  ["開店前に現場で試すこと", [["phone", "iPhone と Android の両方でQRを読み、注文できた"], ["tablet", "お店のタブレットで通知音が聞こえる（厨房の騒音の中で）"], ["wifi", "お客様の携帯回線でも開ける"], ["rush", "昼の混雑を想定し、2人以上で同時に注文した"], ["staff", "店員だけで、卓の開始から会計までできた"], ["print", "QRを印刷し、置く場所で読み取れた"]]],
];
type Mark = "" | "ok" | "fix";
export function Check({ menu, open }: { menu: Menu; open: (g: Go) => void }) {
  const [v, setV] = useSaved<Record<string, { m: Mark; note: string }>>("check", {});
  const [copied, setCopied] = useState("");
  const get = (k: string) => v[k] ?? { m: "" as Mark, note: "" };
  const screens: [string, string, Go][] = [...GUEST.map(([k, l]): [string, string, Go] => [`g:${k}`, `お客様：${l}`, { guest: k }]), ...STAFF.map(([k, l]): [string, string, Go] => [`s:${k}`, `店員：${l}`, { staff: k }])];
  const groups: [string, [string, string, Go?][]][] = [["画面の見た目と動き", screens], ...TODO];
  const all = groups.flatMap(([, l]) => l), ok = all.filter(([k]) => get(k).m === "ok").length, fix = all.filter(([k]) => get(k).m === "fix");
  const waiting = menu.items.filter((m) => m.estimated).length, drawn = menu.items.filter((m) => !m.isPhoto).length;
  const copy = async () => {
    const text = `【瞳薰緣 開発者画面】直してほしいところ\n${fix.map(([k, l]) => `- ${l}${get(k).note ? `：${get(k).note}` : ""}`).join("\n")}`;
    try { await navigator.clipboard.writeText(text); setCopied("コピーしました。Claude にそのまま貼り付けられます"); } catch { setCopied(text); }
  };
  const btn = (k: string, m: Mark, l: string, on: string) => <button aria-pressed={get(k).m === m} className={`min-h-11 min-w-16 rounded-lg border px-3 font-medium ${get(k).m === m ? on : "border-line bg-white"}`} onClick={() => setV({ ...v, [k]: { ...get(k), m: get(k).m === m ? "" : m } })}>{l}</button>;
  return (
    <div className="max-w-4xl space-y-8">
      <div className="space-y-3 rounded-xl border border-line bg-white p-4"><p className="text-xl font-bold tabular-nums">{ok} / {all.length} 件が OK、{fix.length} 件が「直す」</p>
        <p>システムが数えた残り：材料が未確認の品 <b>{waiting}</b>、写真がなく仮の絵の品 <b>{drawn}</b>（この練習用での数です）</p>
        <button className="btn-main" disabled={!fix.length} onClick={() => void copy()}>「直す」の一覧をコピー</button>{copied && <p role="status" className="whitespace-pre-wrap">{copied}</p>}
        <p className="text-sm text-sub">印とメモは、この端末のブラウザにだけ残ります。</p></div>
      {groups.map(([title, l]) => <section key={title}><h2 className="mb-2 text-xl font-bold">{title}</h2><ul className="divide-y divide-line rounded-xl border border-line bg-white">{l.map(([k, text, g]) => <li key={k} className="space-y-2 p-3"><div className="flex flex-wrap items-center gap-2"><span className="min-w-56 flex-1">{text}</span>{g && <button className="btn" onClick={() => open(g)}>開く</button>}{btn(k, "ok", "OK", "border-brand bg-brand text-white")}{btn(k, "fix", "直す", "border-warn bg-warn-soft text-warn")}</div>
        {get(k).m === "fix" && <input className="field" aria-label={`${text}のメモ`} placeholder="どこを、どう直したいか" maxLength={300} value={get(k).note} onChange={(e) => setV({ ...v, [k]: { ...get(k), note: e.target.value } })} />}</li>)}</ul></section>)}
    </div>
  );
}
