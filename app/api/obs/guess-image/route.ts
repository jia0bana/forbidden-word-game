import { getGuessImage } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function GET() {
  const image = await getGuessImage();
  if (!image) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "content-type": image.mime,
      "cache-control": "no-store",
    },
  });
}
