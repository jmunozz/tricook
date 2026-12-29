"use client";
import { useEffect, useRef, useState } from "react";
import { deleteSupply, saveSupply } from "@/lib/actions";
import type { SupplyKind } from "@/lib/db/schema";
import { fromInput, toInput, type InputUnit, type Unit } from "@/lib/domain/units";
import { Icon } from "./icon";
import { Quantity } from "./quantity";
import { MenuCard } from "./ui";

type Row = { id: string; name: string; quantity: string; unit: InputUnit; have: boolean };
type Props = { menuId: string; kind: SupplyKind; placeholder: string; initial: { id: string; name: string; quantity: number | null; unit: Unit; have: boolean }[] };

/** Identifiant v4. `crypto.randomUUID` n'existe pas quand on teste sur son téléphone en http. */
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Liste enregistrée au fur et à mesure : chaque ligne part après une courte pause dans la saisie. */
export function SupplyList({ menuId, kind, placeholder, initial }: Props) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((s) => ({ id: s.id, name: s.name, have: s.have, ...toInput(s.quantity, s.unit) })));
  const [state, setState] = useState<"ok" | "envoi" | "erreur">("ok");
  const pending = useRef(new Map<string, { row: Row; timer: ReturnType<typeof setTimeout> }>());
  const [added, setAdded] = useState("");

  const send = async (row: Row) => {
    pending.current.delete(row.id);
    try {
      await saveSupply(menuId, { id: row.id, kind, name: row.name, have: row.have, ...fromInput(row.quantity, row.unit) });
      if (pending.current.size === 0) setState("ok");
    } catch {
      setState("erreur");
    }
  };
  const change = (id: string, patch: Partial<Row>) => {
    const row = { ...rows.find((r) => r.id === id)!, ...patch };
    setRows((r) => r.map((x) => (x.id === id ? row : x)));
    setState("envoi");
    clearTimeout(pending.current.get(id)?.timer);
    pending.current.set(id, { row, timer: setTimeout(() => void send(row), 500) });
  };
  const add = () => {
    const id = newId();
    setAdded(id);
    setRows((r) => [...r, { id, name: "", quantity: "", unit: "g", have: false }]);
  };
  const remove = async (id: string) => {
    clearTimeout(pending.current.get(id)?.timer);
    pending.current.delete(id);
    setRows((r) => r.filter((x) => x.id !== id));
    try { await deleteSupply(menuId, id); } catch { setState("erreur"); }
  };

  // Si on quitte l'écran avant la fin de la pause, on envoie tout de suite.
  const flush = useRef(() => {});
  useEffect(() => { flush.current = () => { for (const { row, timer } of [...pending.current.values()]) { clearTimeout(timer); void send(row); } }; });
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush.current(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); flush.current(); };
  }, []);

  return (
    <>
      <MenuCard>
        {rows.length > 0 && (
          <div className="lignes">
            {rows.map((r) => (
              <div className="ingredient" key={r.id}>
                <div className="rang">
                  {kind === "placard" && <input type="checkbox" className="case" style={{ marginRight: 6 }} aria-label={`On a déjà ${r.name || "ce produit"}`} checked={r.have} onChange={(e) => change(r.id, { have: e.target.checked })} />}
                  <input className="discret plein" aria-label="Produit" placeholder={placeholder} maxLength={120} value={r.name} autoFocus={r.id === added} onChange={(e) => change(r.id, { name: e.target.value })} />
                  {kind === "placard"
                    ? <span className="note italique" style={r.have ? undefined : { color: "var(--rouge)" }}>{r.have ? "on en a" : "à acheter"}</span>
                    : <Quantity name={r.name} quantity={r.quantity} unit={r.unit} onChange={(c) => change(r.id, c)} />}
                  <button type="button" className="icone" aria-label={`Supprimer ${r.name || "ce produit"}`} onClick={() => void remove(r.id)}><Icon name="croix" size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
        <button type="button" className="lien centre" onClick={add}><Icon name="plus" size={16} />Ajouter un produit</button>
      </MenuCard>
      {state === "erreur"
        ? <p className="erreur centre" role="alert">La dernière modification n’est pas enregistrée. Vérifiez votre connexion, puis modifiez la ligne à nouveau.</p>
        : <p className="note centre">Tout est enregistré au fur et à mesure.</p>}
    </>
  );
}
