import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { PGlite } from "@electric-sql/pglite";
import { buildMenu } from "@/lib/domain/menu";
import type { Menu, RawMenu } from "@/lib/domain/types";

export class RpcError extends Error {
  constructor(public code: string, public detail = "") { super(code); }
}
const KNOWN = /^([A-Z][A-Z_]+)(?::(.*))?$/;
function toError(e: { message?: string; code?: string }) {
  const m = KNOWN.exec(e.message ?? "");
  if (m) return new RpcError(m[1], m[2]);
  if (e.code === "42501") return new RpcError("FORBIDDEN");
  console.error("[db]", e.message);
  return new RpcError("SERVER_ERROR");
}

/** デモモード: 開発サーバーでだけ有効。本番ビルドでは環境変数があっても動かない */
export const isDemo = () => process.env.DEMO_MODE === "1" && process.env.NODE_ENV !== "production";
export const DEMO_COOKIE = "demo_staff";
const g = globalThis as { __demoDb?: Promise<PGlite> };
async function demoRpc(role: "authenticated" | "service_role", fn: string, args: Record<string, unknown>, uid?: string) {
  const { createLocalDb, localRpc } = await import("@/lib/local-db");
  g.__demoDb ??= createLocalDb();
  return localRpc(await g.__demoDb, role, fn, args, uid);
}

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`環境変数 ${k} が未設定です。README を参照してください`);
  return v;
};
export const adminClient = () => createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
export async function staffClient() {
  const jar = await cookies();
  return createServerClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: { getAll: () => jar.getAll(), setAll: (list) => { try { list.forEach((c) => jar.set(c.name, c.value, c.options)); } catch { /* Server Component では proxy.ts が更新する */ } } },
  });
}

/** お客様向け。ブラウザには service_role を渡さず、必ずこのサーバーを通す */
export async function publicRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (isDemo()) return demoRpc("service_role", fn, args).catch((e) => { throw toError(e); }) as Promise<T>;
  const { data, error } = await adminClient().rpc(fn, args);
  if (error) throw toError(error);
  return data as T;
}
/** 店員向け。本人の権限で実行するので RLS が効く */
export async function staffRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (isDemo()) {
    if (!(await isStaff())) throw new RpcError("UNAUTHORIZED");
    const { LOCAL_STAFF_ID } = await import("@/lib/local-db");
    return demoRpc("authenticated", fn, args, LOCAL_STAFF_ID).catch((e) => { throw toError(e); }) as Promise<T>;
  }
  // Cookie の中身は信用しない。署名は Supabase が、店員かどうかは DB の assert_staff() が毎回確かめる。
  // ここで別に問い合わせると通信が増え、操作が目に見えて遅くなる
  const db = await staffClient();
  const { data: auth } = await db.auth.getSession();
  if (!auth.session) throw new RpcError("UNAUTHORIZED");
  const { data, error } = await db.rpc(fn, args);
  if (error?.code === "PGRST301" || error?.code === "PGRST303") throw new RpcError("UNAUTHORIZED");
  if (error) throw toError(error);
  return data as T;
}
export async function isStaff() {
  if (isDemo()) return (await cookies()).get(DEMO_COOKIE)?.value === "1";
  const db = await staffClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return false;
  const { data: row } = await db.from("staff_profiles").select("user_id").eq("user_id", data.user.id).maybeSingle();
  return !!row;
}

export const imageUrl = (path: string) =>
  isDemo() ? `/api/demo-image/${path}` : `${env("NEXT_PUBLIC_SUPABASE_URL")}/storage/v1/object/public/menu-images/${path}`;
export const rawMenu = () => publicRpc<RawMenu>("get_menu");
export const loadMenu = async (): Promise<Menu> => buildMenu(await rawMenu(), imageUrl);

/** 現在時刻。DEMO_NOW はデモモードで営業時間外の動作を試すためだけに使う */
export const now = () => (isDemo() && process.env.DEMO_NOW ? new Date(process.env.DEMO_NOW) : new Date());
