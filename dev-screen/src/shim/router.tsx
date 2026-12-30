import { useMemo, useSyncExternalStore } from "react";
// 枠の中だけの画面移動。住所(URL)は変えず、どの画面かを覚えておく
let state = { path: new URLSearchParams(window.location.search).get("p") ?? "/", n: 0 };
const subs = new Set<() => void>();
export function navigate(path: string) { state = { path, n: state.n + 1 }; window.scrollTo(0, 0); subs.forEach((f) => f()); }
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useLocation = () => useSyncExternalStore(sub, () => state);
export const usePathname = () => useLocation().path;
export const useRouter = () => useMemo(() => ({ push: navigate, replace: navigate, refresh: () => navigate(state.path) }), []);
export const go = navigate;
