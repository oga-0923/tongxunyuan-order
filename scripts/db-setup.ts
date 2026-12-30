// DATABASE_URL の Supabase に、未適用のマイグレーションとシードを投入する
import { readFileSync, readdirSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL を .env.local に設定してください");
const root = new URL("../supabase/", import.meta.url);
const db = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
await db.connect();
try {
  await db.query("create schema if not exists app_private; create table if not exists app_private.migrations(name text primary key, applied_at timestamptz default now())");
  for (const f of readdirSync(new URL("migrations/", root)).filter((x) => x.endsWith(".sql")).sort()) {
    if ((await db.query("select 1 from app_private.migrations where name=$1", [f])).rowCount) { console.log("skip ", f); continue; }
    await db.query("begin");
    await db.query(readFileSync(new URL(`migrations/${f}`, root), "utf8"));
    await db.query("insert into app_private.migrations(name) values ($1)", [f]);
    await db.query("commit");
    console.log("apply", f);
  }
  await db.query(readFileSync(new URL("seed.sql", root), "utf8"));
  console.log("seed  完了（既存の行は上書きしません）");
} catch (e) {
  await db.query("rollback").catch(() => {});
  throw e;
} finally { await db.end(); }
