"use client";
import { useState } from "react";
import { Icon } from "./icon";

export function Invite({ url, name }: { url: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copiez ce lien :", url);
    }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: name, text: `On compose le menu ensemble : ${name}`, url });
    } catch { /* Partage annulé. */ }
  };
  return (
    <section className="carte pile g12" style={{ padding: "18px 16px" }}>
      <div className="rang"><span style={{ color: "var(--bleu)", display: "inline-flex" }}><Icon name="inviter" size={24} /></span><h2>Inviter des gens à collaborer</h2></div>
      <p className="aide">Chacun propose des recettes et voit la liste de courses.</p>
      <div className="deux">
        <button type="button" className="btn" onClick={copy}><Icon name={copied ? "fait" : "copier"} /><span aria-live="polite">{copied ? "Lien copié" : "Copier le lien"}</span></button>
        <button type="button" className="btn" onClick={share}><Icon name="envoyer" />Partager</button>
      </div>
    </section>
  );
}
