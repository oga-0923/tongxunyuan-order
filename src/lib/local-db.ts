import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

// テストとデモモード用のメモリ内 Postgres。本番と同じマイグレーションとシードを流す。
export const LOCAL_STAFF_ID = "00000000-0000-0000-0000-000000000001";
export async function createLocalDb() {
  const dir = join(process.cwd(), "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(dir, "local-stub.sql"), "utf8"));
  for (const f of readdirSync(join(dir, "migrations")).sort()) await db.exec(readFileSync(join(dir, "migrations", f), "utf8"));
  await db.exec(readFileSync(join(dir, "seed.sql"), "utf8"));
  await db.query("insert into staff_profiles(user_id,display_name) values ($1,'demo')", [LOCAL_STAFF_ID]);
  return db;
}

/** 指定したロールとして関数を1つ実行する。RLS と GRANT は本番と同じように効く */
export async function localRpc(db: PGlite, role: "anon" | "authenticated" | "service_role", fn: string, args: Record<string, unknown>, uid = "") {
  if (!/^[a-z_]+$/.test(fn) || !Object.keys(args).every((k) => /^[a-z_]+$/.test(k))) throw new Error("BAD_REQUEST");
  const keys = Object.keys(args).filter((k) => args[k] !== undefined);
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.sub',$1,true)", [uid]);
    await tx.exec(`set local role ${role}`);
    const r = await tx.query<{ r: unknown }>(`select ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(",")}) as r`, keys.map((k) => args[k]));
    return r.rows[0]?.r;
  });
}
