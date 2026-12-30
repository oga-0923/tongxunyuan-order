"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";

// 端末に残す状態（カート・制限の申告）。key が null のとき（キオスク）はメモリだけに持つ
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const read = (key: string, persist: boolean) => {
  if (!memory.has(key) && persist) try { const v = localStorage.getItem(key); if (v) memory.set(key, v); } catch { /* 保存不可の端末はメモリのみ */ }
  return memory.get(key) ?? null;
};
export function useStored<T>(key: string, initial: T, persist: boolean): [T, (next: T | ((cur: T) => T)) => void] {
  const sub = useCallback((f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, []);
  const raw = useSyncExternalStore(sub, () => read(key, persist), () => null);
  const value = useMemo<T>(() => { try { return raw ? JSON.parse(raw) : initial; } catch { return initial; } }, [raw, initial]);
  const set = useCallback((next: T | ((cur: T) => T)) => {
    const cur = read(key, persist);
    const v = JSON.stringify(typeof next === "function" ? (next as (c: T) => T)(cur ? JSON.parse(cur) : initial) : next);
    memory.set(key, v);
    if (persist) try { localStorage.setItem(key, v); } catch { /* 同上 */ }
    listeners.forEach((f) => f());
  }, [key, persist, initial]);
  return [value, set];
}
export function clearStored(prefix: string) {
  for (const k of [...memory.keys()]) if (k.startsWith(prefix)) memory.delete(k);
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k); } catch { /* 同上 */ }
  listeners.forEach((f) => f());
}
/** 別の画面へ状態を引き継ぐ。すでに引き継ぎ先に値があれば上書きしない */
export function handOver(from: string, to: string) {
  const v = read(from, false);
  if (!v || read(to, true)) return;
  memory.set(to, v);
  try { localStorage.setItem(to, v); } catch { /* 同上 */ }
}
