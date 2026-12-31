import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BackBar } from "@/components/bars";
import { SignIn } from "@/components/sign-in";
import { Screen } from "@/components/ui";
import { canSendEmail } from "@/lib/email";
import { safeNext, withNext } from "@/lib/next-path";
import { getCurrentMenu } from "@/lib/queries";
import { getPerson } from "@/lib/session";

export const metadata: Metadata = { title: "Se connecter" };

export default async function Login({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const next = safeNext((await searchParams).suite);
  const person = await getPerson();
  if (person?.email) redirect(next);
  const menu = person && (await getCurrentMenu(person.id, person.currentMenuId));
  const pseudo = withNext("/identification", next);
  const back = person ? { href: "/profil", label: "Mon profil" } : { href: next === "/" ? "/" : pseudo, label: "Retour" };
  return (
    <Screen nav={person !== null} menuId={menu?.id}>
      <BackBar {...back} user={false} />
      {canSendEmail() ? <SignIn next={person ? "/profil" : next} /> : (
        <>
          <header className="entete"><h1>Se connecter</h1><p className="sous-titre">La connexion par email n’est pas encore ouverte. En attendant, un pseudo suffit pour tout faire.</p></header>
          <Link className="btn principal" href={person ? back.href : pseudo}>{person ? "Revenir à mon profil" : "Choisir un pseudo"}</Link>
        </>
      )}
    </Screen>
  );
}
