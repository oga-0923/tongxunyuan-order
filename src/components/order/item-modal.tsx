"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { money } from "@/lib/domain/cart";
import { ALLERGENS } from "@/lib/domain/dietary";
import type { CartLine, Conflict, MenuItem } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { ConflictList, KitchenNotice, Modal, Stepper, TagChip } from "../ui";

export function ItemModal({ item, conflicts, showImageNotice, canOrder, browseOnly, takeout, onAdd, onClose }: {
  item: MenuItem; conflicts: Conflict[]; showImageNotice: boolean; canOrder: boolean; browseOnly?: boolean; takeout: boolean; onAdd: (l: Omit<CartLine, "key">) => void; onClose: () => void;
}) {
  const { t, pick } = useI18n();
  const text = pick(item.t);
  const [qty, setQty] = useState(item.min_qty);
  const [mods, setMods] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const allergens = item.tags.filter((x) => (ALLERGENS as readonly string[]).includes(x.tag));
  const diet = item.tags.filter((x) => !(ALLERGENS as readonly string[]).includes(x.tag));
  const hit = new Set(conflicts.flatMap((c) => c.tags.map((x) => x.tag)));
  const toggle = (code: string, group: string | null) => setMods((cur) => {
    if (cur.includes(code)) return cur.filter((c) => c !== code);
    const rivals = group ? item.modifiers.filter((m) => m.group === group).map((m) => m.code) : [];
    return [...cur.filter((c) => !rivals.includes(c)), code];
  });
  return (
    <Modal title={text?.name} onClose={onClose} footer={canOrder ? (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Stepper value={qty} onChange={setQty} min={item.min_qty} />
        <button className="btn-main flex-1" onClick={() => onAdd({ item_id: item.id, qty, modifiers: mods, note: note.trim() })}>{t("item.add")}　{money(item.price * qty)}</button>
      </div>
    ) : <p className="text-center font-bold">{t(item.is_sold_out ? "menu.sold_out" : browseOnly ? "browse.cannot" : "menu.no_takeout")}</p>}>
      <div className="space-y-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.image} alt={text?.name ?? ""} className="aspect-[4/3] max-h-72 w-full rounded-xl object-cover" />
        {showImageNotice && <p className="-mt-4 text-xs text-sub">{t("notice.image")}</p>}
        <div>
          <p className="text-lg font-bold text-brand">{text?.catchphrase}</p>
          <p className="mt-1">{text?.description}</p>
          <p className="mt-2 text-xl font-bold tabular-nums">{item.unit === "piece" ? t("menu.per_piece", { price: money(item.price) }) : money(item.price)}
            {item.min_qty > 1 && <span className="ml-2 text-base font-medium">{t("menu.min", { n: item.min_qty })}</span>}
            {item.pieces_per_portion && <span className="ml-2 text-base font-medium">{t("menu.pieces", { n: item.pieces_per_portion })}</span>}</p>
        </div>
        {conflicts.length > 0 && <div className="rounded-lg border-2 border-alert bg-alert-soft p-3 text-alert"><p className="font-bold">{t("menu.conflict")}</p><ConflictList conflicts={conflicts} /></div>}
        {item.estimated && <p className="rounded-lg bg-warn-soft p-3 font-medium text-warn">{t("notice.estimated")}</p>}
        {takeout && item.takeout_notice && <p className="rounded-lg bg-warn-soft p-3 text-warn">{t(`to.${item.takeout_notice}`)}</p>}
        <section><h3 className="mb-2 font-bold">{t("item.allergens")}</h3>
          <div className="flex flex-wrap gap-1.5">{allergens.length ? allergens.map((x) => <TagChip key={x.tag} tag={x} full hit={hit.has(x.tag)} />) : t("item.none")}</div></section>
        <section><h3 className="mb-2 font-bold">{t("item.diet")}</h3>
          <div className="flex flex-wrap gap-1.5">{diet.length ? diet.map((x) => <TagChip key={x.tag} tag={x} full hit={hit.has(x.tag)} />) : t("item.none")}</div>
          <p className="mt-2 text-sm text-sub">{t("notice.unlisted")}</p></section>
        <section><h3 className="mb-2 font-bold">{t("item.ingredients")}</h3>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {item.ingredients.map((i) => <li key={i.id} className="flex flex-wrap justify-between gap-x-3 py-1.5"><span>{pick(i.names)}{i.presence !== "contains" && `（${t(`presence.${i.presence}`)}）`}</span><span className="text-sub">{t(`verify.${i.verification}`)}</span></li>)}
          </ul></section>
        <KitchenNotice />
        {canOrder && <section><h3 className="mb-2 font-bold">{t("item.options")}</h3>
          {item.modifiers.length > 0 && <><div className="flex flex-wrap gap-2">{item.modifiers.map((m) => <button key={m.code} aria-pressed={mods.includes(m.code)} onClick={() => toggle(m.code, m.group)} className={`btn ${mods.includes(m.code) ? "border-brand bg-brand-soft font-bold" : ""}`}>{mods.includes(m.code) && <span aria-hidden>✓</span>}{t(`mod.${m.code}` as Key)}</button>)}</div>
            <p className="mt-2 text-sm text-sub">{t("item.options_note")}</p></>}
          <label className="mt-3 block"><span className="text-sm font-medium">{t("item.note")}</span><textarea className="field mt-1" rows={2} maxLength={200} placeholder={t("item.note_ph")} value={note} onChange={(e) => setNote(e.target.value)} /></label></section>}
      </div>
    </Modal>
  );
}
