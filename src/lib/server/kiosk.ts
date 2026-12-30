import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { isDemo } from "./rpc";

// キオスク端末の印。店員が設定画面から付ける。無いと電話番号なしの注文は受け付けない
export const KIOSK_COOKIE = "kiosk";
export const kioskSignature = () => {
  const secret = isDemo() ? "demo" : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY が未設定です");
  return createHmac("sha256", secret).update("kiosk-v1").digest("hex");
};
export async function isKiosk() {
  const a = Buffer.from((await cookies()).get(KIOSK_COOKIE)?.value ?? ""), b = Buffer.from(kioskSignature());
  return a.length === b.length && timingSafeEqual(a, b);
}
