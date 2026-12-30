import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// 本物の API(route.ts) をブラウザで動かすため、サーバー専用の部品だけを差し替える
const swap: Record<string, string> = { "src/lib/server/rpc.ts": "rpc.ts", "src/lib/server/kiosk.ts": "kiosk.ts", "src/lib/nav.ts": "router.tsx" };
const shims: Plugin = {
  name: "browser-shims", enforce: "pre",
  async resolveId(id, from, o) {
    const r = await this.resolve(id, from, { ...o, skipSelf: true });
    const hit = r && Object.keys(swap).find((k) => r.id.split("?")[0] === at(`../${k}`));
    return hit ? at(`./src/shim/${swap[hit]}`) : null;
  },
};
export default defineConfig({
  root: at("."), base: "./", publicDir: at("../public"),
  plugins: [shims, tailwindcss()],
  resolve: { alias: [
    { find: "server-only", replacement: at("./src/shim/empty.ts") }, { find: "next/headers", replacement: at("./src/shim/headers.ts") },
    { find: "next/navigation", replacement: at("./src/shim/router.tsx") }, { find: "next/link", replacement: at("./src/shim/link.tsx") },
    { find: /^@\//, replacement: `${at("../src")}/` },
  ] },
  // 鍵や接続先は一切入れない。Supabase につなぐ処理は、値が空なら動かない
  define: { "process.env.NEXT_PUBLIC_SUPABASE_URL": '""', "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""', "process.env.NEXT_PUBLIC_SITE_URL": '"https://demo.invalid"', "process.env.NODE_ENV": '"production"', "process.env.DEMO_NOW": '"1"' },
  envPrefix: "DEV_SCREEN_ONLY_",
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  server: { fs: { allow: [at("..")] } },
  build: { outDir: at("../dist-dev-screen"), emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 2000, rolldownOptions: { input: [at("./index.html"), at("./frame.html")] } },
});
