"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Key } from "@/i18n";
import { api, ApiError, errorCode, usePoll, uuid } from "@/lib/client";
import { belowMinimum, itemQty, MAX_QTY, money, subtotal } from "@/lib/domain/cart";
import { findConflicts } from "@/lib/domain/dietary";
import type { CartLine, Menu, MenuItem } from "@/lib/domain/types";
import { useStored } from "@/lib/stored";
import { LangSwitch, useErrorText, useI18n } from "../i18n";
import { ConflictList, KitchenNotice, Modal, Stepper, TagChip, useRestrictionLabel } from "../ui";
import { FilterModal, type FilterState } from "./filter-modal";
import { ItemModal } from "./item-modal";

const NO_LINES: CartLine[] = [];
const NO_FILTER: FilterState = { restrictions: [], mode: "warn" };
export type SubmitPayload = { request_id: string; items: Omit<CartLine, "key">[]; restrictions: FilterState["restrictions"]; acknowledged: string[]; locale: string };

/** 内用・持ち帰り・キオスクで共通のメニューとカート。違いは takeout と、カート内に差し込む form だけ */
export function OrderApp({ initialMenu, scope, persist, takeout = false, browseOnly = false, title, actions, form, formError, payNote, onSubmit }: {
  initialMenu: Menu; scope: string; persist: boolean; takeout?: boolean; browseOnly?: boolean; title: React.ReactNode; actions?: React.ReactNode;
  form?: React.ReactNode; formError?: () => string | null; payNote: Key; onSubmit: (p: SubmitPayload) => Promise<void>;
}) {
  const { t, pick, locale } = useI18n();
  const errText = useErrorText();
  const label = useRestrictionLabel();
  const { data: menu, refresh } = usePoll(() => api<Menu>("/api/menu"), 30_000, initialMenu);
  const [lines, setLines] = useStored<CartLine[]>(`${scope}:cart`, NO_LINES, persist);
  const [filter, setFilter] = useStored<FilterState>(`${scope}:filter`, NO_FILTER, persist);
  const [open, setOpen] = useState<string | null>(null);
  const [panel, setPanel] = useState<"filter" | "cart" | "ack" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef({ sig: "", id: "" });

  const codes = useMemo(() => filter.restrictions.map((r) => r.code), [filter]);
  const items = useMemo(() => menu.items.filter((m) => m.is_active).map((m) => ({ ...m, conflicts: findConflicts(m.tags, codes) })), [menu, codes]);
  const byId = useMemo(() => new Map(items.map((m) => [m.id, m])), [items]);
  const cart = lines.filter((l) => byId.has(l.item_id));
  const hiddenCount = filter.mode === "hide" ? items.filter((m) => m.conflicts.length).length : 0;
  const shown = filter.mode === "hide" ? items.filter((m) => !m.conflicts.length) : items;
  const sections = menu.categories.map((c) => ({ id: c, items: shown.filter((m) => m.category_id === c) })).filter((s) => s.items.length);
  const orderable = (m: MenuItem) => !m.is_sold_out && !(takeout && !m.takeout_allowed);
  const low = belowMinimum(cart, items);
  const total = subtotal(cart, items);
  const risky = items.filter((m) => m.conflicts.length && itemQty(cart, m.id));
  const blocked = cart.some((l) => !orderable(byId.get(l.item_id)!));
  const name = (id: string) => pick(byId.get(id)?.t)?.name ?? id;

  const add = (l: Omit<CartLine, "key">) => {
    setLines((cur) => {
      const same = cur.find((x) => x.item_id === l.item_id && x.note === l.note && [...x.modifiers].sort().join() === [...l.modifiers].sort().join());
      return same ? cur.map((x) => (x === same ? { ...x, qty: Math.min(MAX_QTY, x.qty + l.qty) } : x)) : [...cur, { ...l, key: uuid() }];
    });
    setOpen(null); setError(null);
  };
  const setQty = (key: string, qty: number) => setLines((cur) => (qty < 1 ? cur.filter((l) => l.key !== key) : cur.map((l) => (l.key === key ? { ...l, qty } : l))));

  const send = useCallback(async (acknowledged: string[]) => {
    setBusy(true); setError(null);
    const payload = { items: cart.map((l) => ({ item_id: l.item_id, qty: l.qty, modifiers: l.modifiers, note: l.note })), restrictions: filter.restrictions };
    // 同じ内容の再送は同じ番号を使い、通信エラー後の二重注文を防ぐ
    const sig = JSON.stringify(payload);
    if (request.current.sig !== sig) request.current = { sig, id: uuid() };
    try {
      await onSubmit({ request_id: request.current.id, ...payload, acknowledged, locale });
      request.current = { sig: "", id: "" };
      setLines([]); setPanel(null);
    } catch (e) {
      const code = errorCode(e);
      await refresh();
      setError(errText(code) + (e instanceof ApiError && ["SOLD_OUT", "NO_TAKEOUT", "MIN_QTY"].includes(code) ? `（${name(e.detail)}）` : ""));
      setPanel("cart");
    } finally { setBusy(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, filter, locale, onSubmit]);
  const submit = () => {
    const e = formError?.();
    if (e) { setError(errText(e)); return; }
    if (risky.length) setPanel("ack"); else void send([]);
  };
  const openItem = open ? byId.get(open) : undefined;

  return (
    <div className="mx-auto min-h-dvh max-w-6xl pb-28">
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div>{title}</div><LangSwitch />
      </header>
      <div className="space-y-3 px-4">
        <KitchenNotice />
        {actions}
        <button onClick={() => setPanel("filter")} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-brand bg-white px-4 py-2 text-left">
          <span><strong>{t("filter.button")}</strong><br /><span className="text-sm">{codes.length ? `${t("filter.active")}：${filter.restrictions.map((r) => (r.code === "other" ? r.note : label(r.code))).join("、")}` : t("filter.title")}</span></span>
          <span aria-hidden className="text-2xl">›</span>
        </button>
        {codes.length > 0 && <p className="text-sm text-sub">{hiddenCount > 0 && <strong className="text-ink">{t("filter.hidden", { n: hiddenCount })}　</strong>}{t("filter.not_safe")}</p>}
      </div>
      <nav aria-label={t("menu.categories")} className="sticky top-0 z-10 mt-3 overflow-x-auto border-y border-line bg-page/95 px-4 py-2">
        <ul className="flex gap-2">{sections.map((s) => <li key={s.id}><a href={`#c-${s.id}`} className="btn whitespace-nowrap">{t(`cat.${s.id}` as Key)}</a></li>)}</ul>
      </nav>
      <main className="px-4">
        {!sections.length && <p className="py-12 text-center">{t("menu.empty")}</p>}
        {sections.map((s) => (
          <section key={s.id} id={`c-${s.id}`} className="scroll-mt-20 pt-6">
            <h2 className="mb-3 text-xl font-bold">{t(`cat.${s.id}` as Key)}</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {s.items.map((m) => {
                const text = pick(m.t), n = itemQty(cart, m.id), hit = new Set(m.conflicts.flatMap((c) => c.tags.map((x) => x.tag)));
                const sure = m.conflicts.some((c) => c.tags.some((x) => x.presence === "contains"));
                return (
                  <li key={m.id}>
                    <button onClick={() => setOpen(m.id)} className={`relative flex h-full w-full gap-3 rounded-xl border bg-white p-3 text-left ${m.conflicts.length ? "border-2 border-alert" : "border-line"} ${orderable(m) ? "" : "opacity-70"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.image} alt="" loading="lazy" className="size-24 shrink-0 rounded-lg object-cover" />
                      <span className="min-w-0 flex-1">
                        {m.conflicts.length > 0 && <strong className="mb-1 block rounded bg-alert px-2 py-0.5 text-sm text-white">⚠ {t(sure ? "menu.conflict" : "menu.conflict_may")}</strong>}
                        <span className="flex flex-wrap items-center gap-x-2"><strong className="text-lg leading-snug">{text?.name}</strong>{m.is_signature && <span className="rounded bg-star px-1.5 text-sm font-bold">★{t("menu.signature")}</span>}</span>
                        <span className="block text-sm text-sub">{text?.catchphrase}</span>
                        <span className="mt-1 block font-bold tabular-nums">{m.unit === "piece" ? t("menu.per_piece", { price: money(m.price) }) : money(m.price)}{m.min_qty > 1 && <span className="ml-2 text-sm font-medium">{t("menu.min", { n: m.min_qty })}</span>}
                          {!orderable(m) && <span className="ml-2 rounded bg-ink px-2 py-0.5 text-sm text-white">{t(m.is_sold_out ? "menu.sold_out" : "menu.no_takeout")}</span>}
                          {n > 0 && <span className="ml-2 rounded-full bg-brand px-2.5 py-0.5 text-sm text-white">×{n}</span>}</span>
                        <span className="mt-2 flex flex-wrap gap-1">{m.tags.map((x) => <TagChip key={x.tag} tag={x} hit={hit.has(x.tag)} />)}</span>
                        {m.estimated && <span className="mt-1.5 block text-xs text-warn">{t("notice.estimated")}</span>}
                      </span>
                    </button>
                  </li>);
              })}
            </ul>
          </section>
        ))}
        {menu.settings.show_image_notice && <p className="pt-6 text-sm text-sub">{t("notice.image")}</p>}
      </main>
      {!browseOnly && <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <button className="btn-main mx-auto flex w-full max-w-2xl justify-between! text-lg" onClick={() => setPanel("cart")}><span>{t("cart.open")}（{cart.reduce((n, l) => n + l.qty, 0)}）</span><span className="tabular-nums">{money(total)}</span></button>
      </div>}

      {openItem && <ItemModal key={openItem.id} item={openItem} conflicts={openItem.conflicts} showImageNotice={menu.settings.show_image_notice} canOrder={orderable(openItem) && !browseOnly} browseOnly={browseOnly} takeout={takeout} onAdd={add} onClose={() => setOpen(null)} />}
      {panel === "filter" && <FilterModal value={filter} onApply={(v) => { setFilter(v); setPanel(null); }} onClose={() => setPanel(null)} />}
      {panel === "cart" && (
        <Modal title={t("cart.title")} onClose={() => setPanel(null)} footer={cart.length > 0 && <>
          {error && <p role="alert" className="mb-2 rounded-lg bg-alert-soft p-2 font-medium text-alert">{error}</p>}
          <p className="mb-2 flex justify-between text-lg font-bold"><span>{t("cart.subtotal")}</span><span className="tabular-nums">{money(total)}</span></p>
          <button className="btn-main w-full text-lg" disabled={busy || low.length > 0 || blocked} onClick={submit}>{t(busy ? "cart.sending" : "cart.send")}</button></>}>
          {!cart.length ? <p className="py-8 text-center">{t("cart.empty")}</p> : <div className="space-y-4">
            <ul className="divide-y divide-line">{cart.map((l) => { const m = byId.get(l.item_id)!; return (
              <li key={l.key} className="py-3">
                <div className="flex justify-between gap-3"><strong>{pick(m.t)?.name}</strong><span className="tabular-nums">{money(m.price * l.qty)}</span></div>
                {(l.modifiers.length > 0 || l.note) && <p className="text-sm text-sub">{[...l.modifiers.map((c) => t(`mod.${c}` as Key)), l.note].filter(Boolean).join("、")}</p>}
                {m.conflicts.length > 0 && <p className="text-sm font-bold text-alert">⚠ {t("menu.conflict")}：{m.conflicts.map((c) => label(c.code)).join("、")}</p>}
                {takeout && m.takeout_notice && <p className="text-sm text-warn">{t(`to.${m.takeout_notice}`)}</p>}
                {!orderable(m) && <p className="font-bold text-alert">{t(m.is_sold_out ? "menu.sold_out" : "menu.no_takeout")}</p>}
                <div className="mt-2 flex items-center justify-between"><Stepper value={l.qty} onChange={(n) => setQty(l.key, n)} /><button className="btn" onClick={() => setQty(l.key, 0)}>{t("cart.remove")}</button></div>
              </li>); })}</ul>
            {low.map((x) => <p key={x.id} role="alert" className="rounded-lg bg-alert-soft p-3 font-medium text-alert">{t("cart.min_error", { name: name(x.id), min: x.min, qty: x.qty })}</p>)}
            {codes.length ? <p className="rounded-lg border-2 border-alert p-3"><strong>{t("filter.active")}：</strong>{filter.restrictions.map((r) => (r.code === "other" ? r.note : label(r.code))).join("、")} <button className="ml-2 min-h-11 underline" onClick={() => setPanel("filter")}>{t("filter.button")}</button></p>
              : <button className="btn w-full" onClick={() => setPanel("filter")}>{t("cart.declare")}</button>}
            {form}
            <p>{t(payNote)}</p>
            <KitchenNotice />
          </div>}
        </Modal>
      )}
      {panel === "ack" && (
        <Modal tone="alert" wide title={`⚠ ${t("ack.title")}`} onClose={() => setPanel("cart")} footer={<div className="grid gap-2 sm:grid-cols-2"><button className="btn-main text-lg" onClick={() => setPanel("cart")}>{t("ack.back")}</button><button className="btn border-2 border-alert text-alert" disabled={busy} onClick={() => void send(risky.map((m) => m.id))}>{t(busy ? "cart.sending" : "ack.confirm")}</button></div>}>
          <p className="mb-4 text-lg font-bold">{t("ack.lead")}</p>
          <ul className="space-y-3">{risky.map((m) => <li key={m.id} className="rounded-lg border-2 border-alert bg-alert-soft p-4 text-lg"><strong className="text-xl">{pick(m.t)?.name}</strong><ConflictList conflicts={m.conflicts} /></li>)}</ul>
          <div className="mt-4"><KitchenNotice /></div>
        </Modal>
      )}
    </div>
  );
}
export function useNow(ms: number) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => set(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}
