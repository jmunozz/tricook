import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { Rename } from "@/components/rename";
import { BackBar, initial, Screen } from "@/components/ui";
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
        <h2>Mon compte</h2>
        <div className="carte pile g12" style={{ padding: "16px 14px" }}><Rename name={person.name} /><p className="aide">Vos recettes et vos menus sont gardés sur ce téléphone seulement.</p></div>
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
