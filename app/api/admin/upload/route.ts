import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/require-admin";
import { StoreError, writeFile } from "@/lib/admin/store";

const MAX_BYTES = 1.5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/** Check the file's real bytes, not the browser-supplied type, so only genuine images are committed. */
function sniff(b: Uint8Array): string | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** Upload an image into public/images/<folder>/ and return its public path. */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req.method);
  if (denied) return denied;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const folder = String(form?.get("folder") || "uploads");
  const name = String(form?.get("name") || "image");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!/^[a-z0-9-]+$/.test(folder)) return NextResponse.json({ error: "Bad folder" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "Use a WebP, JPG or PNG image" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image must be under 1.5 MB" }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (sniff(bytes) !== file.type) return NextResponse.json({ error: "That file is not a valid WebP, JPG or PNG image" }, { status: 400 });

  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "image";
  const rel = `public/images/${folder}/${safe}-${Date.now().toString(36)}.${ext}`;
  try {
    await writeFile(rel, Buffer.from(bytes), `Website editor: upload ${rel.replace("public/", "")}`);
    return NextResponse.json({ ok: true, path: rel.replace(/^public/, "") });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[admin upload]", e);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
