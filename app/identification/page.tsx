import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandBar } from "@/components/bars";
import { PseudoForm } from "@/components/pseudo-form";
import { Divider, Screen } from "@/components/ui";
import { collaborateToken, safeNext, withNext } from "@/lib/next-path";
import { getPublicMenu } from "@/lib/queries";
import { getPerson } from "@/lib/session";

export const metadata: Metadata = { title: "Qui êtes-vous ?" };

/** Passage obligé avant toute action : un pseudo, ou un compte. */
export default async function Identify({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const next = safeNext((await searchParams).suite);
  if (await getPerson()) redirect(next);
  const token = collaborateToken(next);
  const menu = token ? (await getPublicMenu(token))?.menu : undefined;
  return (
    <Screen nav={false}>
      <BrandBar user={false} />
      <header className="entete">
        {menu && <p className="surtitre">{menu.name}</p>}
        <h1>Qui êtes-vous ?</h1>
        <p className="sous-titre">{menu ? "Votre pseudo s’affiche à côté des recettes que vous proposez." : "Composez à plusieurs le menu et les courses d’un séjour."}</p>
      </header>
      <PseudoForm next={next} />
      <Divider as="p">ou</Divider>
      <div className="pile g8">
        <Link className="btn" href={withNext("/connexion", next)}>Se connecter</Link>
        <p className="aide centre">Avec votre email, pour retrouver vos menus et vos recettes sur tous vos appareils.</p>
      </div>
    </Screen>
  );
}
