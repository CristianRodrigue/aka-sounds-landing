import { readFile } from "node:fs/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const archive = process.env.AKA_CHRISTMAS_2026_PREVIEW_FREE_ZIP;
  if (process.env.NODE_ENV !== "development" || process.env.AKA_CHRISTMAS_2026_PREVIEW !== "true" || !archive) {
    return new Response(null, { status: 404 });
  }

  const zip = await readFile(archive);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="AKA_SOUNDS_HARD_DANCE_PROTOCOL_FREE_EDITION.zip"',
    },
  });
}
