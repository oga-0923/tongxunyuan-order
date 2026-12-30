import type { Settings } from "./types";

// 台湾は夏時間がなく常に UTC+8。端末のタイムゾーンに左右されないよう固定で計算する
const OFFSET = 8 * 3600_000;
export const taipei = (d: Date) => {
  const l = new Date(d.getTime() + OFFSET);
  return { date: l.toISOString().slice(0, 10), minutes: l.getUTCHours() * 60 + l.getUTCMinutes(), weekday: l.getUTCDay() };
};
export const taipeiTime = (iso: string | Date) => new Date(new Date(iso).getTime() + OFFSET).toISOString().slice(11, 16);
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export type PickupReason = "TAKEOUT_DISABLED" | "CLOSED_DAY" | "AFTER_LAST_ORDER" | "BEFORE_OPEN";
type S = Pick<Settings, "open_time" | "last_order_time" | "closed_weekdays" | "slot_minutes" | "min_lead_minutes" | "takeout_enabled">;

/** 今選べる受取方法。最終判定は DB の check_pickup が同じ規則で行う */
export function pickupOptions(s: S, closures: string[], now: Date): { asap: boolean; slots: string[]; reason?: PickupReason } {
  const l = taipei(now);
  if (!s.takeout_enabled) return { asap: false, slots: [], reason: "TAKEOUT_DISABLED" };
  if (s.closed_weekdays.includes(l.weekday) || closures.includes(l.date)) return { asap: false, slots: [], reason: "CLOSED_DAY" };
  const last = toMin(s.last_order_time), open = toMin(s.open_time);
  if (l.minutes > last) return { asap: false, slots: [], reason: "AFTER_LAST_ORDER" };
  const midnight = Date.parse(`${l.date}T00:00:00Z`) - OFFSET;
  const earliest = now.getTime() + s.min_lead_minutes * 60_000;
  const slots: string[] = [];
  for (let m = Math.ceil(open / s.slot_minutes) * s.slot_minutes; m <= last; m += s.slot_minutes) {
    const at = midnight + m * 60_000;
    if (at >= earliest) slots.push(new Date(at).toISOString());
  }
  return l.minutes < open ? { asap: false, slots, reason: "BEFORE_OPEN" } : { asap: true, slots };
}
