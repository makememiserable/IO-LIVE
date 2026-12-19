import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildAar, timelineCsv } from "@/lib/aar";

/** After-action review export for the white cell: ?format=json (everything) or csv (timeline); &lang=zh-TW. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (session.role === "TRAINEE") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  const data = await buildAar(id);
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  const url = new URL(req.url);
  const base = `aar-${data.exercise.name.replace(/[^\w-]+/g, "_").slice(0, 40) || "exercise"}`;
  if (url.searchParams.get("format") === "csv") {
    return new NextResponse(timelineCsv(data, url.searchParams.get("lang") === "zh-TW"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}-timeline.csv"`, "Cache-Control": "no-store" },
    });
  }
  return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), marking: "EXERCISE · FICTIONAL", ...data }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.json"`, "Cache-Control": "no-store" },
  });
}
