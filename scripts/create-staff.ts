// 店員アカウントを作る: STAFF_EMAIL と STAFF_PASSWORD を環境変数で渡す
import { createClient } from "@supabase/supabase-js";
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, STAFF_EMAIL: email, STAFF_PASSWORD: password } = process.env;
if (!url || !key || !email || !password) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / STAFF_EMAIL / STAFF_PASSWORD が必要です");
if (password.length < 12) throw new Error("STAFF_PASSWORD は12文字以上にしてください");
const db = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;
const { error: e2 } = await db.from("staff_profiles").insert({ user_id: data.user.id, display_name: "staff" });
if (e2) throw e2;
console.log("店員アカウントを作成しました");
