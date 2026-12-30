"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { staffCall, usePoll } from "@/lib/client";
import { aggregateTags, ALLERGENS, DIET_TAGS } from "@/lib/domain/dietary";
import type { Presence, RawMenu, Verification } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { tagKey } from "../ui";
import { useBoard } from "./shell";
import { useLoad } from "./use-load";

type Data = { questions: { code: string; group: number; answer: boolean | null }[]; menu: RawMenu };
function PresenceRow({ name, presence, verification, onSet }: { name: string; presence: Presence; verification: Verification; onSet: (p: Presence) => void }) {
  const { t } = useI18n();
  return <li className="flex flex-wrap items-center justify-between gap-2 py-2"><span><strong>{name}</strong><span className={`ml-2 text-sm ${verification === "estimated" ? "font-bold text-warn" : "text-sub"}`}>{t(`verify.${verification}`)}</span></span>
    <span role="group" aria-label={name} className="flex gap-1">{(["contains", "may_contain", "not_contains"] as const).map((p) => <button key={p} aria-pressed={presence === p} onClick={() => onSet(p)} className={`btn px-3 ${presence === p ? (verification === "confirmed" ? "border-brand bg-brand font-bold text-white" : "border-2 border-dashed border-warn font-bold") : ""}`}>{t(`presence.${p}`)}</button>)}</span></li>;
}
function Adder({ label, options, onAdd }: { label: string; options: [string, string][]; onAdd: (id: string) => void }) {
  return <select aria-label={label} className="field mt-2" value="" onChange={(e) => e.target.value && onAdd(e.target.value)}><option value="">＋ {label}</option>{options.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>;
}
export function Checklist() {
  const { t, pick } = useI18n();
  const { act } = useBoard();
  const { data, refresh } = usePoll<Data | null>(() => staffCall<Data>("checklist_data"), 120_000, null);
  useLoad(refresh);
  const [name, setName] = useState("");
  if (!data) return <p>{t("common.loading")}</p>;
  const { questions, menu } = data;
  const run = async (fn: string, a: Record<string, unknown>) => { const ok = await act(fn, a); await refresh(); return ok; };
  const left = menu.items.filter((m) => aggregateTags(m, menu.ingredients).estimated);
  const ingName = (id: string) => pick(menu.ingredients[id]?.names) ?? id;
  const ings = Object.entries(menu.ingredients);
  const badge = (on: boolean) => <span className={`ml-2 rounded px-2 text-sm ${on ? "bg-warn-soft font-bold text-warn" : "bg-brand-soft"}`}>{t(on ? "verify.estimated" : "verify.confirmed")}</span>;
  return (
    <div className="max-w-4xl space-y-8">
      <div className="space-y-2"><p className="text-lg">{t("s.check_lead")}</p><p className="rounded-lg bg-warn-soft p-3 font-medium text-warn">{t("s.check_unsure")}</p>
        <p className="font-bold">{t("s.check_progress", { a: questions.filter((q) => q.answer !== null).length, b: questions.length })}　／　{t("s.check_left", { n: left.length })}</p></div>
      <section><h2 className="mb-2 text-xl font-bold">{t("s.check_q")}</h2><ul className="divide-y divide-line rounded-xl border border-line bg-white px-4">{questions.map((q) => <li key={q.code} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-60 flex-1 text-lg">{t(`q.${q.code}` as Key)}</span>
        <span className="flex gap-2">{[true, false].map((v) => <button key={String(v)} aria-pressed={q.answer === v} className={`btn min-w-20 ${q.answer === v ? "border-brand bg-brand font-bold text-white" : ""}`} onClick={() => run("staff_answer_checklist", { p_code: q.code, p_answer: v })}>{t(v ? "common.yes" : "common.no")}</button>)}</span></li>)}</ul></section>
      <section><h2 className="mb-2 text-xl font-bold">{t("s.check_items")}</h2><div className="space-y-2">{menu.items.map((m) => <details key={m.id} className="rounded-xl border border-line bg-white px-4 py-2"><summary className="min-h-11 cursor-pointer py-2 text-lg"><strong>{pick(m.t)?.name}</strong>{badge(m.ingredients.some((l) => l.verification === "estimated"))}</summary>
        <button className="btn" onClick={() => run("staff_confirm_contains", { p_kind: "item", p_id: m.id })}>{t("s.confirm_contains")}</button>
        <ul className="divide-y divide-line">{m.ingredients.map((l) => <PresenceRow key={l.id} name={ingName(l.id)} presence={l.presence} verification={l.verification} onSet={(p) => run("staff_set_item_ingredient", { p_item: m.id, p_ingredient: l.id, p_presence: p })} />)}</ul>
        <Adder label={t("s.add_ing")} options={ings.filter(([id]) => !m.ingredients.some((l) => l.id === id)).map(([id]) => [id, ingName(id)])} onAdd={(id) => run("staff_set_item_ingredient", { p_item: m.id, p_ingredient: id, p_presence: "contains" })} /></details>)}</div></section>
      <section><h2 className="mb-2 text-xl font-bold">{t("s.check_ings")}</h2>
        <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await run("staff_create_ingredient", { p_names: { "zh-TW": name.trim() } })) setName(""); }}><label className="flex-1">{t("s.new_ing")}<input className="field mt-1" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label><button className="btn">{t("s.new_ing_btn")}</button></form>
        <div className="space-y-2">{ings.map(([id, g]) => <details key={id} className="rounded-xl border border-line bg-white px-4 py-2"><summary className="min-h-11 cursor-pointer py-2 text-lg"><strong>{ingName(id)}</strong>{g.tags.length > 0 && badge(g.tags.some((x) => x.verification === "estimated"))}</summary>
          {g.tags.length > 0 && <button className="btn" onClick={() => run("staff_confirm_contains", { p_kind: "ingredient", p_id: id })}>{t("s.confirm_contains")}</button>}
          <ul className="divide-y divide-line">{g.tags.map((x) => <PresenceRow key={x.tag} name={t(tagKey(x.tag))} presence={x.presence} verification={x.verification} onSet={(p) => run("staff_set_ingredient_tag", { p_ingredient: id, p_tag: x.tag, p_presence: p })} />)}</ul>
          <Adder label={t("s.add_tag")} options={[...ALLERGENS, ...DIET_TAGS].filter((c) => !g.tags.some((x) => x.tag === c)).map((c) => [c, t(tagKey(c))])} onAdd={(c) => run("staff_set_ingredient_tag", { p_ingredient: id, p_tag: c, p_presence: "contains" })} /></details>)}</div></section>
    </div>
  );
}
