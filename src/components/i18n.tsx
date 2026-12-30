"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES, pick, translate, type Key, type Locale } from "@/i18n";

type Ctx = {
  locale: Locale; setLocale: (l: Locale) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  pick: <T>(v: Record<string, T> | undefined) => T | undefined;
};
const I18n = createContext<Ctx | null>(null);

export function I18nProvider({ initial, children }: { initial: Locale; children: React.ReactNode }) {
  const [locale, set] = useState(initial);
  const setLocale = useCallback((l: Locale) => {
    set(l);
    document.documentElement.lang = l;
    document.cookie = `${LOCALE_COOKIE}=${l};path=/;max-age=31536000;samesite=lax`;
  }, []);
  const value = useMemo<Ctx>(() => ({ locale, setLocale, t: (k, v) => translate(locale, k, v), pick: (v) => pick(v, locale) }), [locale, setLocale]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}
export function useI18n() {
  const v = useContext(I18n);
  if (!v) throw new Error("I18nProvider がありません");
  return v;
}
export const useErrorText = () => {
  const { t } = useI18n();
  return useCallback((code: string) => {
    const key = `err.${code}` as Key, s = t(key);
    return s === key ? t("err.DEFAULT") : s;
  }, [t]);
};
export function LangSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div role="group" aria-label={t("lang.label")} className="flex overflow-hidden rounded-lg border border-line bg-white text-sm">
      {LOCALES.map((l) => (
        <button key={l.code} lang={l.code} aria-pressed={locale === l.code} onClick={() => setLocale(l.code)}
          className={`min-h-10 px-2.5 whitespace-nowrap ${locale === l.code ? "bg-brand font-bold text-white" : "text-ink"}`}>{l.label}</button>
      ))}
    </div>
  );
}
export { DEFAULT_LOCALE };
