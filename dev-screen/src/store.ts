import { useState } from "react";
/** この端末にだけ残す値（仮の経費、チェックの結果） */
export function useSaved<T>(key: string, initial: T): [T, (v: T) => void] {
  const k = `txy-dev:${key}`;
  const [v, set] = useState<T>(() => { try { const s = localStorage.getItem(k); return s ? { ...initial, ...JSON.parse(s) } : initial; } catch { return initial; } });
  return [v, (n) => { set(n); try { localStorage.setItem(k, JSON.stringify(n)); } catch { /* 保存できない端末では、開いている間だけ残る */ } }];
}
export const ERR: Record<string, string> = {
  AFTER_LAST_ORDER: "ラストオーダー後の時刻です。「試す時刻」を営業中に変えてください", BEFORE_OPEN: "開店前の時刻です。「試す時刻」を営業中に変えてください", CLOSED_DAY: "休業日です。「試す時刻」を営業中に変えてください",
  TOO_MANY: "短い時間に注文が続いたため、制限がかかりました（本番と同じ動きです）。1分待つか、別の卓で試してください", SOLD_OUT: "売り切れの品が入っています。店員画面の「メニュー」で戻してください", SESSION_CLOSED: "この卓はまだ開始されていません", ITEM_NOT_FOUND: "メニューから外した品が入っています", TAKEOUT_DISABLED: "持ち帰りが「設定」でオフになっています",
};
