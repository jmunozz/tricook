import { NextResponse, type NextRequest } from "next/server";
import { PATH_HEADER, SESSION_COOKIE, sessionCookieOptions } from "./lib/session-cookie";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, request.nextUrl.pathname);
  const response = NextResponse.next({ request: { headers } });
  // Repousse l'expiration à chaque visite : on n'oublie quelqu'un qu'après 400 jours d'absence.
  // Seulement à l'ouverture d'une page : une requête de fond qui finit tard remettrait l'ancien jeton après une connexion.
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const opening = request.method === "GET" && (request.headers.get("sec-fetch-dest") ?? "document") === "document";
  if (token && opening) response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
}

export const config = { matcher: ["/((?!_next/|api/|icone|icon|apple-icon|manifest).*)"] };
