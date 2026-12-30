import { cookies } from "next/headers";
import { handle, readJson } from "@/lib/server/http";
import { DEMO_COOKIE, isDemo, RpcError, staffClient } from "@/lib/server/rpc";

export const POST = (req: Request) => handle(async () => {
  const b = await readJson<{ action: string; email?: string; password?: string }>(req);
  if (isDemo()) {
    const jar = await cookies();
    if (b.action === "logout") jar.delete(DEMO_COOKIE); else jar.set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/" });
    return { ok: true };
  }
  const db = await staffClient();
  if (b.action === "logout") { await db.auth.signOut({ scope: "local" }); return { ok: true }; }
  const { data, error } = await db.auth.signInWithPassword({ email: String(b.email ?? ""), password: String(b.password ?? "") });
  if (error) throw new RpcError("UNAUTHORIZED");
  const { data: row } = await db.from("staff_profiles").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!row) { await db.auth.signOut({ scope: "local" }); throw new RpcError("UNAUTHORIZED"); }
  return { ok: true };
});
