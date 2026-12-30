import { LoginForm } from "@/components/staff/login";
import { isDemo } from "@/lib/server/rpc";
export const dynamic = "force-dynamic";
export default function Login() { return <LoginForm demo={isDemo()} />; }
