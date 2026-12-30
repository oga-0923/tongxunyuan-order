import { publicRpc } from "@/lib/server/rpc";
// Vercel Cron が1日1回呼ぶ。保存期間を過ぎた個人情報を消す
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  return Response.json({ purged: await publicRpc<number>("purge_personal_data") });
}
