import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { BrandBar } from "@/components/bars";
import { Icon, type IconName } from "@/components/icon";
import { MenuHeader } from "@/components/menu-header";
import { Refresh } from "@/components/refresh";
import { Divider, Dotted, Plate, Screen } from "@/components/ui";
import { getDb } from "@/lib/db";
import { people, type SupplyKind } from "@/lib/db/schema";
import { dayName, daysBetween, MOMENT_LABELS, MOMENTS } from "@/lib/domain/dates";
import { formatQuantity } from "@/lib/domain/units";
import { getMenu, getSlots, getSupplies } from "@/lib/queries";

type Props = { params: Promise<{ menuId: string }> };
const STAY: [SupplyKind, string, IconName][] = [["petit-dejeuner", "Petit-déjeuner", "petit-dejeuner"], ["apero", "Apéro", "apero"], ["placard", "Placard", "placard"]];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await getMenu((await params).menuId)).menu.name };
}

export default async function MenuPage({ params }: Props) {
  const { menuId } = await params;
  const { menu, person, isCreator } = await getMenu(menuId);
  const [slots, supplies] = await Promise.all([getSlots(menuId), getSupplies(menuId)]);
  if (person.currentMenuId !== menuId) after(async () => { await (await getDb()).update(people).set({ currentMenuId: menuId }).where(eq(people.id, person.id)); });

  const planned = slots.filter((s) => s.recipes.length > 0).length;
  return (
    <Screen tab="menu" menuId={menuId}>
      <Refresh menuId={menuId} revision={menu.revision} />
      <BrandBar />
      <MenuHeader menu={menu} isCreator={isCreator}>
        <Link className="btn compact plein" style={{ maxWidth: 170 }} href={`/m/${menuId}/partager`}><Icon name="partager" size={16} />Partager</Link>
        {planned > 0
          ? <Link className="btn compact plein" style={{ maxWidth: 170 }} href={`/m/${menuId}/apercu`}><Icon name="oeil" size={16} />Aperçu</Link>
          : <span className="btn compact plein" style={{ maxWidth: 170 }} role="link" aria-disabled="true"><Icon name="oeil" size={16} />Aperçu</span>}
      </MenuHeader>

      <div className="info pile g8">
        {slots.length <= 14 && <div className="etiquettes" style={{ gap: 6 }} aria-hidden="true">{slots.map((s, i) => <Plate key={s.id} full={i < planned} />)}</div>}
        <strong>{planned === 0 ? "Aucun repas prévu" : `${planned} repas prévu${planned > 1 ? "s" : ""}`} sur {slots.length}</strong>
      </div>

      <section className="carte menu" aria-label="Repas">
        <div className="vichy" aria-hidden="true" />
        <div className="carte-corps" style={{ paddingBottom: 12 }}>
          {daysBetween(menu.startDate, menu.endDate).map((day) => (
            <div key={day}>
              <Divider>{dayName(day)}</Divider>
              <div className="lignes">
                {MOMENTS.map((moment) => {
                  const slot = slots.find((s) => s.date === day && s.moment === moment);
                  const label = <span className="surtitre"><Icon name={moment} size={13} />{MOMENT_LABELS[moment]}</span>;
                  if (!slot) return <div key={moment} className="repas"><span className="plein pile g2">{label}<span className="aucun">Pas de repas</span></span></div>;
                  return (
                    <Link key={moment} className="repas" href={`/m/${menuId}/c/${slot.id}`}>
                      <span className="plein pile g2">{label}{slot.recipes.length === 0 ? <span className="manque">À choisir</span> : slot.recipes.map((r) => <span key={r.id} className="nom">{r.title}</span>)}</span>
                      <Icon name="suivant" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="pile g6">
        <Divider>Pour tout le séjour</Divider>
        <div className="lignes">
          {STAY.map(([kind, title, icon]) => {
            const items = supplies.filter((s) => s.kind === kind && s.name);
            return (
              <div key={kind} className="pile g2" style={{ paddingBottom: 12 }}>
                <div className="rang" style={{ minHeight: 52 }}><span style={{ color: "var(--bleu)", display: "inline-flex" }}><Icon name={icon} size={20} /></span><strong>{title}</strong></div>
                <div style={{ paddingLeft: 32, fontSize: 15, lineHeight: 1.6 }}>
                  {items.length === 0 && <p className="aide italique">Rien pour l’instant</p>}
                  {items.map((s) => <Dotted key={s.id} name={s.name} value={kind === "placard" ? (s.have ? "on en a" : "à acheter") : formatQuantity(s.quantity, s.unit)} />)}
                </div>
                <Link className="btn compact" style={{ alignSelf: "center", marginTop: 4 }} href={`/m/${menuId}/sejour/${kind}`} aria-label={`Ajouter ou modifier, ${title}`}><Icon name="crayon" size={16} />Ajouter ou modifier</Link>
              </div>
            );
          })}
        </div>
      </section>
    </Screen>
  );
}
