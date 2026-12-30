import type { NextConfig } from "next";

// QR に入れる URL。Vercel では、どの確認用 URL で店側画面を開いても本番の住所になるようにする
const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (production ? `https://${production}` : "");

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SITE_URL: siteUrl },
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite", "sharp"],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" }, // URL に含まれる卓・注文トークンを外へ漏らさない
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    }];
  },
};
export default nextConfig;
