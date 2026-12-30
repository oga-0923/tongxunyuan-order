import { cookies } from "next/headers";
import { handle, readJson } from "@/lib/server/http";
import { KIOSK_COOKIE, kioskSignature } from "@/lib/server/kiosk";
import { DEMO_COOKIE, isDemo, isStaff, RpcError, staffClient } from "@/lib/server/rpc";

export const POST = (req: Request) => handle(async () => {
  await readJson(req);
  if (!(await isStaff())) throw new RpcError("UNAUTHORIZED");
  const jar = await cookies();
  jar.set(KIOSK_COOKIE, kioskSignature(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 86400 * 365 });
  if (isDemo()) jar.delete(DEMO_COOKIE); else await (await staffClient()).auth.signOut({ scope: "local" });
  return { ok: true };
});
