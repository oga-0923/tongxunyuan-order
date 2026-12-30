"use client";
import Link from "next/link";
import type { Key } from "@/i18n";
import type { Settings } from "@/lib/domain/types";
import { LangSwitch, useI18n } from "./i18n";
import { KitchenNotice } from "./ui";

export function HomeView({ settings: s }: { settings: Settings }) {
  const { t } = useI18n();
  return <main className="mx-auto max-w-xl space-y-6 px-4 py-8">
    <div className="flex justify-end"><LangSwitch /></div>
    <div><h1 className="text-4xl font-bold text-brand">{s.shop_name}</h1><p className="mt-2 text-lg">{t("home.lead")}</p></div>
    <p>{s.address}<br />{s.phone}<br />{s.open_time.slice(0, 5)}–{s.close_time.slice(0, 5)}（{t("s.closed_days")}：{s.closed_weekdays.map((d) => t(`wd.${d}` as Key)).join("、")}）</p>
    <Link href="/takeout" className="btn-main w-full text-lg">{t("to.title")}</Link>
    <p>{t("home.dine")}</p><KitchenNotice />
  </main>;
}
