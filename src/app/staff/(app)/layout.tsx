import { redirect } from "next/navigation";
import { StaffShell } from "@/components/staff/shell";
import { isDemo, isStaff } from "@/lib/server/rpc";
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  if (!(await isStaff())) redirect("/staff/login");
  return <StaffShell demo={isDemo()}>{children}</StaffShell>;
}
