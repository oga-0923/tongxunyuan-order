import { en } from "./en";
import { ja } from "./ja";
import { zhTW, type Dict } from "./zh-TW";

// 言語を足す手順: 1) id.ts などの辞書を作る 2) ここに登録 3) menu_item_translations と ingredient_translations に行を足す
export const LOCALES = [
  { code: "zh-TW", label: "繁體中文", dict: zhTW },
  { code: "en", label: "English", dict: en },
  { code: "ja", label: "日本語", dict: ja },
] as const satisfies readonly { code: string; label: string; dict: Dict }[];
export type Locale = (typeof LOCALES)[number]["code"];
export type Key = keyof Dict;
export const DEFAULT_LOCALE: Locale = "zh-TW";
export const LOCALE_COOKIE = "locale";
export const toLocale = (v?: string | null): Locale => LOCALES.find((l) => l.code === v)?.code ?? DEFAULT_LOCALE;

export function translate(locale: Locale, key: Key, vars: Record<string, string | number> = {}) {
  const text: string = (LOCALES.find((l) => l.code === locale) ?? LOCALES[0]).dict[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
/** DB の多言語テキスト。未翻訳の言語は中国語に戻す */
export const pick = <T,>(t: Record<string, T> | undefined, locale: string): T | undefined => t?.[locale] ?? t?.[DEFAULT_LOCALE];
