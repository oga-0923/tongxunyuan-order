import type { PGlite } from "@electric-sql/pglite";

// メモリ内 Postgres の共通部分。テスト・デモ(Node)と、開発者画面(ブラウザ)の両方が使う
export const LOCAL_STAFF_ID = "00000000-0000-0000-0000-000000000001";
/** 本番と同じマイグレーションとシードを、順番どおりに流す */
export async function applyLocalSql(db: PGlite, stub: string, migrations: string[], seed: string) {
  for (const sql of [stub, ...migrations, seed]) await db.exec(sql);
  await db.query("insert into staff_profiles(user_id,display_name) values ($1,'demo')", [LOCAL_STAFF_ID]);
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
