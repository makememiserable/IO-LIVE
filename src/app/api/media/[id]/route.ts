import fs from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveStorageKey } from "@/lib/media-files";

export const runtime = "nodejs";

/**
 * Serves a photo or video to signed-in users. Trainees only get media attached to a
 * post they can see (in their exercise, not removed by the platform). Supports byte
 * ranges, which Safari needs to play video.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse(null, { status: 401 });
  const { id } = await params;
  const asset = await db.mediaAsset.findUnique({ where: { id } });
  if (!asset) return new NextResponse(null, { status: 404 });
  if (session.role === "TRAINEE") {
    const visible = await db.postMedia.findFirst({
      where: { assetId: id, post: { label: { not: "REMOVED" }, exercise: { participants: { some: { userId: session.uid } } } } },
    });
    // After ENDEX, an open debrief shows every photo and video again, removed ones included.
    const debrief =
      !visible &&
      (await db.postMedia.findFirst({
        where: { assetId: id, post: { exercise: { status: "ENDED", debriefOpen: true, participants: { some: { userId: session.uid } } } } },
      }));
    if (!visible && !debrief) return new NextResponse(null, { status: 404 });
  }
  const file = resolveStorageKey(asset.storageKey);
  const stat = file ? await fs.promises.stat(file).catch(() => null) : null;
  if (!file || !stat?.isFile()) return new NextResponse(null, { status: 404 });

  const headers: Record<string, string> = {
    "Content-Type": asset.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };
  const size = stat.size;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const body = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
    return new NextResponse(body, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const body = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
  return new NextResponse(body, { headers: { ...headers, "Content-Length": String(size) } });
}
