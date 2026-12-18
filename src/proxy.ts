import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import type { Role } from "@/lib/constants";

// Which roles may open each area. Pages re-check with requireRole().
const AREAS: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/control", roles: ["CONTROLLER", "ADMIN"] },
  { prefix: "/trainee", roles: ["TRAINEE", "CONTROLLER", "ADMIN"] },
];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login") return NextResponse.next();
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.redirect(new URL("/login", req.url));
  const area = AREAS.find((a) => pathname.startsWith(a.prefix));
  if (area && !area.roles.includes(session.role)) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

// api/uploads is left out so large videos stream to disk; the route checks the session itself.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/uploads|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
