import { unstable_rethrow } from "next/navigation";

export const OFFLINE = "La connexion a échoué. Réessayez dans un instant.";

/** Lance une action : renvoie le message d'erreur, ou null. Une coupure réseau ne fait pas perdre la saisie. */
export async function attempt(run: () => Promise<{ error: string } | void>): Promise<string | null> {
  try {
    return (await run())?.error ?? null;
  } catch (error) {
    unstable_rethrow(error); // Les redirections de Next passent par une exception.
    return OFFLINE;
  }
}
