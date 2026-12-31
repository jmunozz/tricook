/** Où aller après s'être identifié. On n'accepte qu'un chemin interne, jamais l'adresse d'un autre site. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !/^\/[\w/-]*$/.test(value) || value.startsWith("//")) return "/";
  return /^\/(identification|connexion)(\/|$)/.test(value) ? "/" : value;
}

/** Chemin qui veut dire « rejoindre ce menu dès que la personne est identifiée ». */
export const collaboratePath = (token: string) => `/menu/${token}/collaborer`;
export const collaborateToken = (path: string) => /^\/menu\/([\w-]+)\/collaborer$/.exec(path)?.[1] ?? null;

export const withNext = (page: string, next: string) => (next === "/" ? page : `${page}?suite=${encodeURIComponent(next)}`);
