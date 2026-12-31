export const SESSION_COOKIE = "lemenu";
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production" && process.env.COOKIE_HTTP !== "1",
  path: "/",
  maxAge: 400 * 24 * 60 * 60, // Le maximum accepté par les navigateurs.
} as const;

/** En-tête posé par `proxy.ts` : la page demandée, pour y revenir après l'identification. */
export const PATH_HEADER = "x-lemenu-chemin";
