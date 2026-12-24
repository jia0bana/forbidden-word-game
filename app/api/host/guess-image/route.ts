import { sameOriginOk } from "@/lib/auth";
import { getGuessImage, setGuessImage } from "@/lib/game";
import { json } from "@/lib/http";
import { MAX_GUESS_IMAGE_BYTES, allowedImageType, sniffImage } from "@/lib/image";

export const dynamic = "force-dynamic";

export async function GET() {
  const image = await getGuessImage();
  if (!image) return new Response(null, { status: 404, headers: { "cache-control": "private, no-store" } });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "content-type": image.mime,
      "cache-control": "private, no-store",
    },
  });
}

export async function POST(request: Request) {
  if (!sameOriginOk(request)) return json({ error: "請從主辦頁上傳" }, 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "圖片格式不正確" }, 400);
  }
  const file = form.get("image");
  if (!(file instanceof File)) return json({ error: "請選擇圖片" }, 400);
  if (file.size <= 0 || file.size > MAX_GUESS_IMAGE_BYTES) {
    return json({ error: "圖片請小於 1.5 MB" }, 400);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImage(bytes);
  if (!sniffed || !allowedImageType(sniffed)) {
    return json({ error: "只接受 PNG、JPG、WEBP 或 GIF" }, 400);
  }
  await setGuessImage(bytes, sniffed);
  return json({ ok: true });
}
