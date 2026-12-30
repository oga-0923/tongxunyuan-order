import { useState } from "react";
import { ALLERGENS, DIET_FILTERS, findConflicts } from "@/lib/domain/dietary";
import type { Menu } from "@/lib/domain/types";
import { ja } from "./business";

export function Food({ menu, open }: { menu: Menu; open: () => void }) {
  const [sel, setSel] = useState("halal");
  const items = menu.items.filter((m) => m.is_active), done = items.filter((m) => !m.estimated).length;
  const label = (c: string) => (c.startsWith("a:") ? ja(`tag.${c.slice(2)}`) : ja(`filter.${c}`));
  const split = (code: string) => { const g = { contains: [] as string[], may: [] as string[], none: [] as string[] }; for (const m of items) { const c = findConflicts(m.tags, [code])[0]; g[!c ? "none" : c.tags.some((t) => t.presence === "contains") ? "contains" : "may"].push(m.t.ja.name); } return g; };
  const row = (code: string) => { const g = split(code); return <tr key={code} className={`border-b border-line last:border-0 ${sel === code ? "bg-brand-soft" : ""}`}><th scope="row" className="p-0 text-left font-medium"><button className="min-h-11 w-full px-3 text-left underline decoration-line underline-offset-4" aria-pressed={sel === code} onClick={() => setSel(code)}>{label(code)}</button></th><td className="px-3 text-right">{g.contains.length}</td><td className="px-3 text-right">{g.may.length}</td><td className="px-3 text-right">{g.none.length}</td></tr>; };
  const s = split(sel);
  const names = (t: string, l: string[]) => <div><h3 className="font-bold">{t}（{l.length}品）</h3><p>{l.join("、") || "なし"}</p></div>;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-warn-soft p-3 text-warn"><p className="font-medium">店主が材料を確認し終えた品：{done} / {items.length} 品。確認が終わるまでは、AIの推定をもとにした表示です。</p><button className="btn" onClick={open}>材料の確認を開く</button></div>
      <p>制限を選ぶと、その制限のお客様にどう見えるかを品ごとに確かめられます。「記載なし」は、登録した材料に見当たらないという意味で、<b>安全という意味ではありません</b>。</p>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="overflow-x-auto rounded-xl border border-line bg-white"><table className="w-full tabular-nums"><thead className="text-sub"><tr>{["制限", "含む", "可能性あり", "記載なし"].map((h, i) => <th key={h} scope="col" className={`border-b border-line px-3 py-2 font-medium whitespace-nowrap ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead><tbody>{Object.keys(DIET_FILTERS).map(row)}{ALLERGENS.map((a) => row(`a:${a}`))}</tbody></table></div>
        <div className="space-y-4 rounded-xl border border-line bg-white p-4 xl:sticky xl:top-20"><h2 className="text-xl font-bold">{label(sel)}</h2>{names("含む", s.contains)}{names("可能性あり", s.may)}{names("記載なし", s.none)}</div>
      </div>
    </div>
  );
}
