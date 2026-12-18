import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { canView } from "@/lib/feed";
import { getDisinfoState } from "@/lib/disinfo";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await canView(session, id))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const state = await getDisinfoState(id, session);
  if (!state) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}
