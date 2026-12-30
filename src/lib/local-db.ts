import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { applyLocalSql } from "./local-rpc";

export { LOCAL_STAFF_ID, localRpc } from "./local-rpc";
// テストとデモモード用のメモリ内 Postgres。本番と同じマイグレーションとシードを流す。
export async function createLocalDb() {
  const dir = join(process.cwd(), "supabase"), read = (f: string) => readFileSync(join(dir, f), "utf8");
  const db = new PGlite();
  await applyLocalSql(db, read("local-stub.sql"), readdirSync(join(dir, "migrations")).sort().map((f) => read(`migrations/${f}`)), read("seed.sql"));
  return db;
}
