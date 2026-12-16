"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ROLE_HOME, type Role } from "@/lib/constants";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { LOCALE_COOKIE, isLocale } from "@/i18n/request";

export type LoginState = { error?: "invalid"; username?: string } | undefined;

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = username ? await db.user.findUnique({ where: { username } }) : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return { error: "invalid", username };

  const jar = await cookies();
  const role = user.role as Role;
  jar.set(SESSION_COOKIE, await signSession({ uid: user.id, role, name: user.displayName }), sessionCookieOptions);
  if (isLocale(user.locale) && !jar.get(LOCALE_COOKIE)) jar.set(LOCALE_COOKIE, user.locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect(ROLE_HOME[role]);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function setLocale(form: FormData) {
  const locale = form.get("locale");
  if (isLocale(locale)) (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  const returnTo = String(form.get("returnTo") || "/");
  // Only same-site paths, never "//host" or a full URL.
  redirect(returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/");
}
