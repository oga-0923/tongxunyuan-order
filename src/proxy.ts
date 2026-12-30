import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// 店員のログイン期限を更新する。API は自分で Cookie を更新できるので対象外（通信を1往復減らす）。
// 可否の判定は各ページと API（isStaff + RLS）で行う
export async function proxy(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let res = NextResponse.next({ request: req });
  if (!url || !key) return res;
  const db = createServerClient(url, key, { cookies: { getAll: () => req.cookies.getAll(), setAll: (list) => {
    list.forEach((c) => req.cookies.set(c.name, c.value));
    res = NextResponse.next({ request: req });
    list.forEach((c) => res.cookies.set(c.name, c.value, c.options));
  } } });
  await db.auth.getUser();
  return res;
}
export const config = { matcher: ["/staff/:path*"] };
