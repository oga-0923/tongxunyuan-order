import { handle, readJson } from "@/lib/server/http";
import { rawMenu, RpcError, staffRpc } from "@/lib/server/rpc";

const ALLOWED = new Set(["staff_board", "staff_set_status", "staff_review_order", "staff_pay_order", "staff_open_table", "staff_close_table", "staff_reissue_code", "staff_resolve_call",
  "staff_update_item", "staff_checklist", "staff_answer_checklist", "staff_set_item_ingredient", "staff_set_ingredient_tag", "staff_confirm_contains", "staff_create_ingredient",
  "staff_update_settings", "staff_set_closure", "staff_report"]);
export const POST = (req: Request) => handle(async () => {
  const { fn, args } = await readJson<{ fn: string; args: Record<string, unknown> }>(req);
  if (fn === "checklist_data") {
    const questions = await staffRpc("staff_checklist"); // 先に店員かどうかを確認する
    return { questions, menu: await rawMenu() };
  }
  if (!ALLOWED.has(fn)) throw new RpcError("BAD_REQUEST");
  return staffRpc(fn, args ?? {});
});
