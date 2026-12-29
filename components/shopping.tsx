"use client";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { checkItem } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import type { ShoppingList as List } from "@/lib/domain/shopping";
import { Divider } from "./ui";

export function ShoppingList({ menuId, list, children }: { menuId: string; list: List; children?: ReactNode }) {
  const [shown, mark] = useOptimistic(list, (current, change: { key: string; checked: boolean }) => ({
    ...current,
    done: current.done + (change.checked ? 1 : -1),
    aisles: current.aisles.map((a) => ({ ...a, items: a.items.map((i) => (i.key === change.key ? { ...i, checked: change.checked } : i)) })),
  }));
  const [error, setError] = useState("");
  const [, start] = useTransition();
  return (
    <>
      <p className="sous-titre centre" aria-live="polite" style={{ marginTop: -16 }}>{shown.done} sur {shown.total} dans le chariot</p>
      {error && <p className="erreur centre" role="alert">{error}</p>}
      {children}
      {shown.aisles.map((aisle) => (
        <section key={aisle.name} className="pile g2">
          <Divider>{aisle.name}</Divider>
          <div className="lignes">
            {aisle.items.map((i) => (
              <label key={i.key} className={i.checked ? "article pris" : "article"}>
                <input type="checkbox" className="case" checked={i.checked} onChange={(e) => { const checked = e.target.checked; start(async () => { mark({ key: i.key, checked }); setError((await attempt(() => checkItem(menuId, i.key, checked))) ?? ""); }); }} />
                <span className="quoi"><strong>{i.label}</strong><span className="note italique" style={{ lineHeight: 1.35 }}>{i.detail}</span></span>
                <span className="combien">{i.quantity}</span>
              </label>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
