import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/lib/constants";
import { looksLikeHeic, sniffMedia, storageDir } from "@/lib/media-files";
import { assetView } from "@/lib/media-library";

export const runtime = "nodejs";

/**
 * White cell upload of one photo or video. The browser sends the raw file as the
 * request body (so big videos stream to disk instead of filling memory).
 * Query: exerciseId, name (the original file name).
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role === "TRAINEE") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const exerciseId = url.searchParams.get("exerciseId") ?? "";
  const name = (url.searchParams.get("name") ?? "upload").replace(/[\u0000-\u001f]/g, "").slice(0, 120);
  const ex = await db.exercise.findUnique({ where: { id: exerciseId } });
  if (!ex) return NextResponse.json({ error: "notFound" }, { status: 404 });
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_VIDEO_BYTES) return NextResponse.json({ error: "tooLarge" }, { status: 413 });
  if (!req.body) return NextResponse.json({ error: "empty" }, { status: 400 });

  const dir = path.join(storageDir(), "uploads");
  await fs.promises.mkdir(dir, { recursive: true });
  const id = randomUUID().replace(/-/g, "");
  const tmp = path.join(dir, `${id}.part`);
  const out = fs.createWriteStream(tmp);
  let bytes = 0;
  let head = Buffer.alloc(0);
  try {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_VIDEO_BYTES) {
        await reader.cancel();
        throw new Error("tooLarge");
      }
      if (head.length < 32) head = Buffer.concat([head, Buffer.from(value.subarray(0, 32))]);
      if (!out.write(value)) await new Promise<void>((r) => out.once("drain", () => r()));
    }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
  } catch (e) {
    out.destroy();
    await fs.promises.rm(tmp, { force: true });
    const tooLarge = e instanceof Error && e.message === "tooLarge";
    return NextResponse.json({ error: tooLarge ? "tooLarge" : "uploadFailed" }, { status: tooLarge ? 413 : 400 });
  }

  const sniff = sniffMedia(head);
  const reject = async (error: string, status: number) => {
    await fs.promises.rm(tmp, { force: true });
    return NextResponse.json({ error }, { status });
  };
  if (!bytes) return reject("empty", 400);
  if (!sniff) return reject(looksLikeHeic(head) ? "heic" : "unsupported", 415);
  if (sniff.kind === "IMAGE" && bytes > MAX_IMAGE_BYTES) return reject("tooLarge", 413);

  const file = `${id}.${sniff.ext}`;
  await fs.promises.rename(tmp, path.join(dir, file));
  const asset = await db.mediaAsset.create({
    data: { exerciseId: ex.id, kind: sniff.kind, mime: sniff.mime, bytes, storageKey: `upload/${file}`, originalName: name, uploadedBy: session.uid },
    include: { _count: { select: { posts: true } } },
  });
  return NextResponse.json(assetView(asset));
}
