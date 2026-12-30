"use client";
import { useState } from "react";
import type { Key } from "@/i18n";
import { ALLERGENS, DIET_FILTERS } from "@/lib/domain/dietary";
import type { Restriction } from "@/lib/domain/types";
import { useI18n } from "../i18n";
import { KitchenNotice, Modal } from "../ui";

export type FilterState = { restrictions: Restriction[]; mode: "warn" | "hide" };
export function FilterModal({ value, onApply, onClose }: { value: FilterState; onApply: (v: FilterState) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [codes, setCodes] = useState(value.restrictions.map((r) => r.code).filter((c) => c !== "other"));
  const [other, setOther] = useState(value.restrictions.find((r) => r.code === "other")?.note ?? "");
  const [mode, setMode] = useState(value.mode);
  const box = (code: string, key: Key) => (
    <label key={code} className={`flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 ${codes.includes(code) ? "border-2 border-brand bg-brand-soft font-bold" : "border-line"}`}>
      <input type="checkbox" className="size-5 accent-brand" checked={codes.includes(code)} onChange={(e) => setCodes(e.target.checked ? [...codes, code] : codes.filter((c) => c !== code))} />{t(key)}
    </label>
  );
  const apply = () => onApply({ mode, restrictions: [...codes.map((code) => ({ code })), ...(other.trim() ? [{ code: "other", note: other.trim() }] : [])] });
  return (
    <Modal title={t("filter.title")} onClose={onClose} footer={<div className="flex gap-3"><button className="btn" onClick={() => { setCodes([]); setOther(""); }}>{t("filter.clear")}</button><button className="btn-main flex-1" onClick={apply}>{t("filter.apply")}</button></div>}>
      <div className="space-y-5">
        <p>{t("filter.lead")}</p>
        <KitchenNotice />
        <fieldset><legend className="mb-2 font-bold">{t("filter.diet")}</legend><div className="grid gap-2 sm:grid-cols-2">{Object.keys(DIET_FILTERS).map((c) => box(c, `filter.${c}` as Key))}</div></fieldset>
        <fieldset><legend className="mb-2 font-bold">{t("filter.allergy")}</legend><div className="grid gap-2 sm:grid-cols-2">{ALLERGENS.map((c) => box(`a:${c}`, `tag.${c}`))}</div></fieldset>
        <label className="block"><span className="font-bold">{t("filter.other_label")}</span><input className="field mt-1" maxLength={200} placeholder={t("filter.other_ph")} value={other} onChange={(e) => setOther(e.target.value)} /></label>
        <fieldset><legend className="mb-2 font-bold">{t("filter.mode")}</legend><div className="grid gap-2 sm:grid-cols-2">
          {(["warn", "hide"] as const).map((m) => <label key={m} className="flex min-h-12 items-center gap-3 rounded-lg border border-line px-3"><input type="radio" name="mode" className="size-5 accent-brand" checked={mode === m} onChange={() => setMode(m)} />{t(`filter.mode_${m}`)}</label>)}</div></fieldset>
        <p className="text-sm text-sub">{t("filter.not_safe")}</p>
      </div>
    </Modal>
  );
}
