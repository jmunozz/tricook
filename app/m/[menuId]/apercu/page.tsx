import Link from "next/link";
import { Icon } from "@/components/icon";
import { MenuHeader } from "@/components/menu-header";
import { BackBar, Divider, MenuCard, Screen } from "@/components/ui";
import { COURSE_LABELS } from "@/lib/domain/courses";
import { longDayName, MOMENT_LABELS } from "@/lib/domain/dates";
import { getMenu, getSlots } from "@/lib/queries";

export default async function Preview({ params }: { params: Promise<{ menuId: string }> }) {
  const { menuId } = await params;
  const { menu, isCreator } = await getMenu(menuId);
  const slots = await getSlots(menuId);
  const filled = slots.filter((s) => s.recipes.length > 0);
  const missing = slots.length - filled.length;
  const days = [...new Set(filled.map((s) => s.date))];
  return (
    <Screen tab="menu" menuId={menuId}>
      <BackBar href={`/m/${menuId}`} label="Menu" />
      <MenuHeader menu={menu} isCreator={isCreator}>
        <Link className="btn compact plein" style={{ maxWidth: 170 }} href={`/m/${menuId}/partager`}><Icon name="partager" size={16} />Partager</Link>
      </MenuHeader>
      <MenuCard bottom>
        {missing > 0 && <p className="badge gris" style={{ alignSelf: "center" }}>Menu en cours : {missing > 1 ? `${missing} repas restent` : "1 repas reste"} à choisir</p>}
        {days.map((day) => (
          <div key={day} className="pile g18">
            <Divider>{longDayName(day)}</Divider>
            {filled.filter((s) => s.date === day).map((s) => (
              <div key={s.id} className="entete g12">
                <span className="surtitre"><Icon name={s.moment} size={13} />{MOMENT_LABELS[s.moment]}</span>
                {s.recipes.map((r) => (
                  <div key={r.id} className="pile g2">
                    {s.recipes.length > 1 && <span className="surtitre gris" style={{ alignSelf: "center" }}>{COURSE_LABELS[r.course]}</span>}
                    <span className="nom">{r.title}</span><span className="note italique">par {r.by}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </MenuCard>
    </Screen>
  );
}
