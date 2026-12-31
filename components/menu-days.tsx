import type { Slot } from "@/lib/queries";
import { COURSE_LABELS } from "@/lib/domain/courses";
import { longDayName, MOMENT_LABELS } from "@/lib/domain/dates";
import { Icon } from "./icon";
import { Divider } from "./ui";

/** Le menu tel qu'on le lit : les repas choisis, jour par jour. */
export function MenuDays({ slots }: { slots: Slot[] }) {
  const filled = slots.filter((s) => s.recipes.length > 0);
  const missing = slots.length - filled.length;
  if (filled.length === 0) return <p className="aide centre" style={{ padding: "12px 0" }}>Aucun repas choisi pour l’instant.</p>;
  return (
    <>
      {missing > 0 && <p className="badge gris" style={{ alignSelf: "center" }}>Menu en cours : {missing > 1 ? `${missing} repas restent` : "1 repas reste"} à choisir</p>}
      {[...new Set(filled.map((s) => s.date))].map((day) => (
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
    </>
  );
}
