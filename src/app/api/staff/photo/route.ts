import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { handle } from "@/lib/server/http";
import { adminClient, isDemo, isStaff, RpcError, staffRpc } from "@/lib/server/rpc";

// 端末側で縮小した画像を受け取り、WebP に変換して保存する。再エンコードで位置情報などの EXIF も消える
export const POST = (req: Request) => handle(async () => {
  if (!(await isStaff())) throw new RpcError("UNAUTHORIZED");
  const id = new URL(req.url).searchParams.get("item") ?? "";
  if (!/^[a-z0-9_]+$/.test(id) || !req.headers.get("content-type")?.startsWith("image/")) throw new RpcError("BAD_REQUEST");
  const input = Buffer.from(await req.arrayBuffer());
  if (input.length > 4_000_000) throw new RpcError("BAD_IMAGE");
  const out = await sharp(input, { limitInputPixels: 40_000_000 }).rotate().resize(1200, 900, { fit: "cover" }).webp({ quality: 80 }).toBuffer().catch(() => { throw new RpcError("BAD_IMAGE"); });
  const name = `${id}-${Date.now()}.webp`;
  if (isDemo()) {
    const dir = join(process.cwd(), ".demo-uploads");
    await mkdir(dir, { recursive: true }); await writeFile(join(dir, name), out);
  } else {
    const { error } = await adminClient().storage.from("menu-images").upload(name, out, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) { console.error(error); throw new RpcError("SERVER_ERROR"); }
  }
  await staffRpc("staff_update_item", { p_id: id, p_patch: { image_path: name } });
  return { image_path: name };
});
