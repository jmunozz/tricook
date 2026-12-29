import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "./lib/session-cookie";

/** Repousse l'expiration à chaque visite : on n'oublie quelqu'un qu'après 400 jours d'absence. */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token && request.method === "GET") response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
}

export const config = { matcher: ["/((?!_next/|api/|icone|manifest).*)"] };
