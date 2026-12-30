import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDemo } from "@/lib/server/rpc";
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isDemo() || !/^[a-z0-9_]+-\d+\.webp$/.test(name)) return new Response(null, { status: 404 });
  const f = await readFile(join(process.cwd(), ".demo-uploads", name)).catch(() => null);
  return f ? new Response(new Uint8Array(f), { headers: { "content-type": "image/webp" } }) : new Response(null, { status: 404 });
}
