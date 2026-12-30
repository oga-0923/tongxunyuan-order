"use client";
import { useEffect, useId, useRef } from "react";
import type { Key } from "@/i18n";
import type { Conflict, ItemTag } from "@/lib/domain/types";
import { useI18n } from "./i18n";

/** ネイティブ dialog。フォーカスの閉じ込めと Esc はブラウザに任せる */
export function Modal({ title, onClose, children, footer, tone = "plain", wide }: {
  title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; tone?: "plain" | "alert"; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { t } = useI18n();
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-white p-0 sm:m-auto sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"} ${tone === "alert" ? "border-4 border-alert" : ""}`}>
      <div className="flex max-h-[94dvh] flex-col">
        <header className={`flex items-start justify-between gap-3 px-4 py-3 ${tone === "alert" ? "bg-alert text-white" : "border-b border-line"}`}>
          <h2 id={id} className={`font-bold ${tone === "alert" ? "text-2xl" : "text-xl"}`}>{title}</h2>
          <button onClick={onClose} className="btn shrink-0 text-ink">{t("common.close")}</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
        {footer && <footer className="border-t border-line bg-white px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </dialog>
  );
}

const ICON: Record<string, string> = {
  gluten: "🌾", crustacean: "🦐", mollusc: "🦑", fish: "🐟", egg: "🥚", milk: "🥛", peanut: "🥜", tree_nut: "🌰", sesame: "🥯", soy: "🫘", celery: "🥬", mustard: "🌼",
  sulfite: "🧪", mango: "🥭", buckwheat: "🍜", pork: "🐖", beef: "🐄", chicken: "🐓", lard: "🫙", alcohol: "🍶", animal_broth: "🍲", allium: "🧅", spicy: "🌶️",
};
export const tagKey = (tag: string) => `tag.${tag}` as Key;
export function TagChip({ tag, full, hit }: { tag: ItemTag; full?: boolean; hit?: boolean }) {
  const { t } = useI18n();
  const name = t(tagKey(tag.tag));
  const may = tag.presence === "may_contain";
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 leading-snug ${full ? "text-sm" : "text-xs"} ${may ? "border-dashed" : ""} ${hit ? "border-2 border-alert bg-alert-soft font-bold text-alert" : "border-[#9db0a7] bg-white text-ink"}`}>
      <span aria-hidden>{ICON[tag.tag]}</span>
      {full ? name : name.replace(/\s*[（(].*$/, "")}
      {may && <span className={full ? "" : "text-sub"}>{full ? `· ${t("presence.may_contain")}` : <><span aria-hidden>?</span><span className="sr-only">{t("presence.may_contain")}</span></>}</span>}
      {full && <span className="text-xs text-sub">· {t(`verify.${tag.verification}`)}</span>}
    </span>
  );
}
export function useRestrictionLabel() {
  const { t } = useI18n();
  return (code: string) => t((code.startsWith("a:") ? `tag.${code.slice(2)}` : `filter.${code}`) as Key);
}
export function ConflictList({ conflicts }: { conflicts: Conflict[] }) {
  const { t } = useI18n();
  const label = useRestrictionLabel();
  return (
    <ul className="space-y-1">
      {conflicts.map((c) => (
        <li key={c.code}><strong>{label(c.code)}</strong>：{c.tags.map((x) => `${t(tagKey(x.tag))}（${t(`presence.${x.presence}`)}）`).join("、")}</li>
      ))}
    </ul>
  );
}
/** 全ページ共通の免責文。「安全」と読める表現を足さないこと */
export function KitchenNotice() {
  const { t } = useI18n();
  return <p role="note" className="border-l-4 border-warn bg-warn-soft px-3 py-2 text-sm text-warn">{t("notice.kitchen")}</p>;
}
export function Stepper({ value, onChange, min = 0 }: { value: number; onChange: (n: number) => void; min?: number }) {
  const { t } = useI18n();
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={t("item.qty")}>
      <button className="btn size-11 px-0 text-xl" aria-label={t("item.less")} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output className="min-w-10 text-center text-lg font-bold tabular-nums">{value}</output>
      <button className="btn size-11 px-0 text-xl" aria-label={t("item.more")} disabled={value >= 99} onClick={() => onChange(value + 1)}>＋</button>
    </div>
  );
}
