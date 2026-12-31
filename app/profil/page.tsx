import type { Metadata } from "next";
import Link from "next/link";
import { BackBar } from "@/components/bars";
import { Icon } from "@/components/icon";
import { Rename } from "@/components/rename";
import { initial, Screen } from "@/components/ui";
import { signOut } from "@/lib/account-actions";
import { showMenu } from "@/lib/actions";
import { dateRange } from "@/lib/domain/dates";
import { getCurrentMenu, getMyMenus } from "@/lib/queries";
import { requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Mon profil" };

export default async function Profile() {
  const person = await requirePerson();
  const [menus, current] = await Promise.all([getMyMenus(person.id), getCurrentMenu(person.id, person.currentMenuId)]);
  return (
    <Screen menuId={current?.id}>
      <BackBar href={current ? `/m/${current.id}` : "/nouveau"} label="Menu" />
      <header className="entete"><span className="pastille grande" aria-hidden="true">{initial(person.name)}</span><h1>{person.name}</h1></header>
      <section className="pile g12">
        <div className="rang"><h2 className="plein">Mon compte</h2><span className={person.email ? "badge" : "badge gris"}>{person.email ? "Connecté" : "Non connecté"}</span></div>
        <div className="carte pile g18" style={{ padding: "16px 14px" }}>
          <Rename name={person.name} />
          {person.email ? (
            <div className="pile g4">
              <span className="etiquette">Email</span>
              <span>{person.email}</span>
              <p className="aide">Vous retrouvez vos menus et vos recettes sur tous vos appareils.</p>
              <form action={signOut}><button className="lien">Se déconnecter</button></form>
            </div>
          ) : (
            <div className="pile g12">
              <p className="aide">On vous reconnaît sur ce navigateur seulement. Connectez-vous pour ne pas perdre vos menus et vos recettes, et les retrouver sur tous vos appareils.</p>
              <Link className="btn" href="/connexion">Se connecter</Link>
            </div>
          )}
        </div>
      </section>
      <section className="pile g12">
        <h2>Mes menus</h2>
        {menus.length > 0 && (
          <div className="carte menu">
            {menus.map((m, i) => {
              const on = m.id === current?.id;
              return (
                <form key={m.id} action={showMenu.bind(null, m.id)}>
                  <button className="rang" aria-current={on || undefined} style={{ width: "100%", minHeight: 68, padding: "12px 14px", border: 0, borderTop: i ? "1px solid var(--trait)" : 0, background: on ? "var(--bleu-clair)" : "#fff", textAlign: "left" }}>
                    <span className="plein pile g2"><span className="nom">{m.name}</span><span className="note">{dateRange(m.startDate, m.endDate)}, créé par {m.createdBy === person.id ? "vous" : m.creator}</span></span>
                    {on ? <span className="badge blanc">Affiché</span> : <span className="lien">Afficher</span>}
                  </button>
                </form>
              );
            })}
          </div>
        )}
        <Link className="btn principal" href="/nouveau"><Icon name="plus" />Nouveau menu</Link>
      </section>
    </Screen>
  );
}
