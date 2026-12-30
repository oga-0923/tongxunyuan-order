// .env.local の書き間違いを探す。値そのものは表示しない
import pg from "pg";
const e = process.env, ng: string[] = [];
const need = (k: string, ok: (v: string) => boolean, hint: string) => { const v = e[k] ?? ""; if (!v) ng.push(`${k}: 未入力`); else if (!ok(v)) ng.push(`${k}: ${hint}`); };
/** 旧形式(JWT)のキーに書かれた role を読む */
const role = (v: string) => { try { return JSON.parse(Buffer.from(v.split(".")[1] ?? "", "base64url").toString()).role; } catch { return ""; } };
need("NEXT_PUBLIC_SUPABASE_URL", (v) => /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(v), "https://xxxx.supabase.co の形にしてください（末尾の / は不要）");
need("NEXT_PUBLIC_SUPABASE_ANON_KEY", (v) => v.startsWith("sb_publishable_") || role(v) === "anon", "公開用のキーではありません。秘密のキーを入れていないか確認してください");
need("SUPABASE_SERVICE_ROLE_KEY", (v) => v.startsWith("sb_secret_") || role(v) === "service_role", "Secret key（または service_role）ではありません");
need("DATABASE_URL", (v) => /^postgres(ql)?:\/\//.test(v) && !/\[YOUR|ここに/.test(v), "接続文字列の形ではないか、DBパスワードへの書き換えが済んでいません");
need("STAFF_EMAIL", (v) => /^\S+@\S+\.\S+$/.test(v), "メールアドレスの形にしてください");
need("STAFF_PASSWORD", (v) => v.length >= 12, "12文字以上にしてください");
const ref = /^https:\/\/([a-z0-9]+)\./.exec(e.NEXT_PUBLIC_SUPABASE_URL ?? "")?.[1];
if (ref && e.DATABASE_URL && !e.DATABASE_URL.includes(ref)) ng.push("DATABASE_URL: Project URL と別のプロジェクトのようです");
const region = /@aws-\d+-([a-z0-9-]+)\.pooler/.exec(e.DATABASE_URL ?? "")?.[1];
if (region) console.log(`DBの場所: ${region}${region === "ap-northeast-1" ? "（東京）" : "（東京ではありません。本番は東京に作ってください）"}`);
if (!ng.length) {
  const db = new pg.Client({ connectionString: e.DATABASE_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 15_000 });
  try {
    await db.connect();
    const r = await db.query("select tablename from pg_tables where schemaname='public' order by 1");
    console.log(`DB接続: OK（public の表 ${r.rowCount} 件${r.rowCount ? "：" + r.rows.map((x) => x.tablename).join(", ") : ""}）`);
  } catch (x) { ng.push(`DATABASE_URL: 接続できません（${(x as { code?: string }).code ?? "不明"}）。DBパスワードと Session pooler の文字列を確認してください`); } finally { await db.end().catch(() => {}); }
  const r = await fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: e.NEXT_PUBLIC_SUPABASE_ANON_KEY! } }).catch(() => null);
  if (!r?.ok) ng.push(`NEXT_PUBLIC_SUPABASE_ANON_KEY: Supabase に拒否されました（${r?.status ?? "通信エラー"}）`);
  else if (!(await r.json()).disable_signup) console.log("注意: 新規登録(Sign up)が有効のままです。Authentication の設定でオフにしてください");
  const a = await fetch(`${e.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users?per_page=1`, { headers: { apikey: e.SUPABASE_SERVICE_ROLE_KEY! } }).catch(() => null);
  if (!a?.ok) ng.push(`SUPABASE_SERVICE_ROLE_KEY: Supabase に拒否されました（${a?.status ?? "通信エラー"}）。鍵が途中で切れていないか確認してください`);
}
console.log(ng.length ? "要修正:\n- " + ng.join("\n- ") : "設定: OK");
process.exit(ng.length ? 1 : 0);
