"use client";
import { useOptimistic, useTransition } from "react";
import { setFavorite } from "@/lib/actions";
import { attempt } from "@/lib/attempt";
import { Icon } from "./icon";

export function Favorite({ id, title, favorite }: { id: string; title: string; favorite: boolean }) {
  const [on, setOn] = useOptimistic(favorite);
  const [, start] = useTransition();
  return (
    <button type="button" className="icone bleue bord" aria-pressed={on} aria-label={`Favorite : ${title}`}
      onClick={() => start(async () => { setOn(!on); await attempt(() => setFavorite(id, !on)); })}>
      <Icon name="coeur" size={22} filled={on} />
    </button>
  );
}
