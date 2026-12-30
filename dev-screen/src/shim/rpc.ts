import type { PGlite } from "@electric-sql/pglite";
import { buildMenu } from "@/lib/domain/menu";
import type { Menu, RawMenu } from "@/lib/domain/types";
import { LOCAL_STAFF_ID, localRpc } from "@/lib/local-rpc";
import { store } from "./headers";

// src/lib/server/rpc.ts のブラウザ版。権限(ロールとRLS)は本物と同じように効く
export class RpcError extends Error { constructor(public code: string, public detail = "") { super(code); } }
const toError = (e: { message?: string; code?: string }) => {
  const m = /^([A-Z][A-Z_]+)(?::(.*))?$/.exec(e.message ?? "");
  if (m) return new RpcError(m[1], m[2]);
  if (e.code === "42501") return new RpcError("FORBIDDEN");
  console.error("[db]", e.message);
  return new RpcError("SERVER_ERROR");
};
export const env = { db: null as PGlite | null, clock: null as number | null, photos: new Map<string, string>() };
const call = <T>(role: "authenticated" | "service_role", fn: string, args: Record<string, unknown>, uid?: string) =>
  localRpc(env.db!, role, fn, args, uid).catch((e) => { throw toError(e); }) as Promise<T>;

export const DEMO_COOKIE = "demo_staff";
export const isDemo = () => true;
export const isStaff = async () => store.get(DEMO_COOKIE)?.value === "1";
export const now = () => (env.clock ? new Date(env.clock) : new Date());
export const publicRpc = <T>(fn: string, args: Record<string, unknown> = {}) => call<T>("service_role", fn, args);
export async function staffRpc<T>(fn: string, args: Record<string, unknown> = {}) {
  if (!(await isStaff())) throw new RpcError("UNAUTHORIZED");
  return call<T>("authenticated", fn, args, LOCAL_STAFF_ID);
}
/** 開発者画面そのものの操作。店員画面でログアウトしていても動く */
export const ownerRpc = <T>(fn: string, args: Record<string, unknown> = {}) => call<T>("authenticated", fn, args, LOCAL_STAFF_ID);
export const imageUrl = (p: string) => env.photos.get(p) ?? "";
export const rawMenu = () => publicRpc<RawMenu>("get_menu");
export const loadMenu = async (): Promise<Menu> => {
  const m = buildMenu(await rawMenu(), imageUrl);
  return { ...m, items: m.items.map((i) => ({ ...i, image: i.image.replace(/^\//, "./") })) }; // 置き場所がサイトの直下でなくても絵が出るように
};
const none = () => { throw new RpcError("SERVER_ERROR"); };
export const adminClient = none, staffClient = none;
