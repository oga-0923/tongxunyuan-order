"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error { constructor(public code: string, public detail = "") { super(code); } }
export async function api<T = unknown>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch { throw new ApiError("NETWORK"); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? "DEFAULT", data?.detail);
  return data as T;
}
export const errorCode = (e: unknown) => (e instanceof ApiError ? e.code : "DEFAULT");
export const staffCall = <T = unknown>(fn: string, args: Record<string, unknown> = {}) => api<T>("/api/staff/rpc", { fn, args });

/** 一定間隔で再取得する。画面が隠れている間は止め、戻ったらすぐ取り直す */
export function usePoll<T>(load: () => Promise<T>, ms: number, initial: T) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const fn = useRef(load);
  const seq = useRef(0);
  useEffect(() => { fn.current = load; });
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try { const d = await fn.current(); if (n === seq.current) { setData(d); setError(null); } }
    catch (e) { if (n === seq.current) setError(errorCode(e)); }
  }, []);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") void refresh(); };
    const id = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [ms, refresh]);
  return { data, error, refresh };
}
/** http の LAN 内で試すスマホでは crypto.randomUUID が使えないため、自前で作る */
export function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
