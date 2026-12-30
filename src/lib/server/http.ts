import "server-only";
import { RpcError } from "./rpc";

const STATUS: Record<string, number> = { UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, SESSION_CLOSED: 410, TOO_MANY: 429, SERVER_ERROR: 500, NEEDS_ACK: 409 };
export async function handle(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn(), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    const err = e instanceof RpcError ? e : e instanceof SyntaxError ? new RpcError("BAD_REQUEST") : null;
    if (!err) console.error(e);
    const code = err?.code ?? "SERVER_ERROR";
    return Response.json({ error: code, detail: err?.detail ?? "" }, { status: STATUS[code] ?? 400 });
  }
}
/** JSON だけを受け付ける。フォーム経由の他サイトからの送信(CSRF)を防ぐ */
export async function readJson<T>(req: Request): Promise<T> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new RpcError("BAD_REQUEST");
  const text = await req.text();
  if (text.length > 60_000) throw new RpcError("BAD_REQUEST");
  const v = JSON.parse(text);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new RpcError("BAD_REQUEST");
  return v as T;
}
