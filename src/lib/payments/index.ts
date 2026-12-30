// 決済の差し込み口。第1段階はレジでの現金払いだけ。
// LINE Pay・街口支付を足すときは PaymentProvider を実装して providers に登録し、
// payments テーブルに status='pending' で行を作り、Webhook の署名検証後に 'paid' にする。
export type PaymentIntent = { orderIds: string[]; amount: number; currency: "TWD"; returnUrl: string };
export type PaymentStart = { kind: "pay_at_counter" } | { kind: "redirect"; url: string; providerRef: string };
export interface PaymentProvider {
  id: string;
  start(intent: PaymentIntent): Promise<PaymentStart>;
  /** Webhook の署名を検証し、結果を返す */
  verify?(request: Request): Promise<{ providerRef: string; status: "paid" | "failed" }>;
}
export const cash: PaymentProvider = { id: "cash", start: async () => ({ kind: "pay_at_counter" }) };
export const providers: Record<string, PaymentProvider> = { cash };
