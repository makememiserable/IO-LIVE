import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { synthesize, ttsConfigured, voiceFor } from "@/lib/tts";

const body = z.object({
  text: z.string().min(1).max(1200),
  lang: z.enum(["en", "zh-TW"]),
  seed: z.string().max(80),
  gender: z.enum(["female", "male"]).nullish(),
});

/** Reads a press question aloud with a neural voice. 501 means: use the browser's voices. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!ttsConfigured()) return NextResponse.json({ error: "not configured" }, { status: 501 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { text, lang, seed, gender } = parsed.data;
  try {
    const audio = await synthesize(text, lang, voiceFor(lang, seed, gender));
    return new NextResponse(audio, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    console.error("Text to speech failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "speech service failed" }, { status: 502 });
  }
}
