"use client";
import { useState } from "react";
import { Icon } from "./icon";

export function ShareLink({ url, name }: { url: string; name: string }) {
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
      await navigator.share({ title: name, text: `Menu : ${name}`, url });
    } catch { /* Partage annulé. */ }
  };
  return (
    <section className="carte pile g12" style={{ padding: "18px 16px" }}>
      <div className="rang"><span style={{ color: "var(--bleu)", display: "inline-flex" }}><Icon name="lien" size={24} /></span><h2>Lien du menu</h2></div>
      <p className="aide">Toute personne qui a ce lien peut voir le menu et y collaborer.</p>
      <div className="deux">
        <button type="button" className="btn" onClick={copy}><Icon name={copied ? "fait" : "copier"} /><span aria-live="polite">{copied ? "Lien copié" : "Copier le lien"}</span></button>
        <button type="button" className="btn" onClick={share}><Icon name="envoyer" />Partager</button>
      </div>
    </section>
  );
}
