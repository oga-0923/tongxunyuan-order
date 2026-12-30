import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP, Noto_Sans_TC } from "next/font/google";
import { cookies } from "next/headers";
import { I18nProvider } from "@/components/i18n";
import { LOCALE_COOKIE, toLocale } from "@/i18n";
import "./globals.css";

const tc = Noto_Sans_TC({ variable: "--font-tc", preload: false, display: "swap" });
const jp = Noto_Sans_JP({ variable: "--font-jp", preload: false, display: "swap" });

export const metadata: Metadata = { title: "瞳薰緣美食坊", description: "台南永康・點餐", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#115443" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = toLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return (
    <html lang={locale} className={`${tc.variable} ${jp.variable}`}>
      <body><I18nProvider initial={locale}>{children}</I18nProvider></body>
    </html>
  );
}
