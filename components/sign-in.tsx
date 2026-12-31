"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { sendCode, signInWithCode, type ToAdd } from "@/lib/account-actions";
import { attempt, OFFLINE } from "@/lib/attempt";
import { Icon } from "./icon";

type Step = { name: "email" } | { name: "code" } | { name: "pseudo" } | { name: "ajout"; toAdd: ToAdd };
const KEY = "lemenu:connexion";
const TEN_MINUTES = 10 * 60_000;

function remember(address: string | null) {
  try {
    if (address) localStorage.setItem(KEY, JSON.stringify({ email: address, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch { /* Stockage indisponible. */ }
}

const several = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Un email, un code à 6 chiffres, puis un pseudo si c'est la première fois, ou l'accord pour ajouter au compte ce qui est sur ce navigateur. */
export function SignIn({ next }: { next: string }) {
  const [step, setStep] = useState<Step>({ name: "email" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pseudo, setPseudo] = useState("");
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  const [pending, start] = useTransition();

  // Pendant qu'on lit ses emails, le téléphone peut fermer l'app : on reprend à la saisie du code.
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { email: string; at: number } | null;
      if (!kept || Date.now() - kept.at > TEN_MINUTES) return;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage n'existe pas au rendu serveur
      setEmail(kept.email);
      setStep({ name: "code" });
    } catch { /* Stockage indisponible. */ }
  }, []);

  const send = (again = false) => start(async () => {
    setResent(false);
    const failure = await attempt(() => sendCode(email));
    setError(failure ?? "");
    if (failure) return;
    remember(email);
    setCode("");
    setResent(again);
    setStep({ name: "code" });
  });

  const signIn = () => start(async () => {
    setResent(false);
    remember(null); // En cas de succès l'action redirige : rien ne s'exécute après.
    const failure = await attempt(async () => {
      const answer = await signInWithCode(next, { email, code, pseudo: step.name === "pseudo" ? pseudo : undefined, confirmed: step.name === "ajout" });
      if (answer && "needsPseudo" in answer) {
        setPseudo(answer.needsPseudo);
        setStep({ name: "pseudo" });
        return;
      }
      if (answer && "toAdd" in answer) return setStep({ name: "ajout", toAdd: answer.toAdd });
      return answer;
    });
    remember(email);
    setError(failure ?? "");
    // Le code a pu expirer entre-temps : on revient là où l'on peut en redemander un.
    if (failure && failure !== OFFLINE && (step.name === "ajout" || (step.name === "pseudo" && pseudo.trim()))) setStep({ name: "code" });
  });

  const changeEmail = () => { remember(null); setError(""); setStep({ name: "email" }); };
  const form = (submit: () => void) => ({ className: "pile g12", noValidate: true, onChange: () => setError(""), onSubmit: (e: React.FormEvent) => { e.preventDefault(); submit(); } });
  const alert = error && <p className="erreur" role="alert">{error}</p>;

  if (step.name === "email") {
    return (
      <>
        <header className="entete"><h1>Se connecter</h1><p className="sous-titre">On vous envoie un code par email, sans mot de passe.</p></header>
        <form {...form(() => send())}>
          <div className="champ">
            <label htmlFor="email">Votre email</label>
            <input className="saisie" id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" maxLength={254} placeholder="alix@exemple.fr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {alert}
          <button className="btn principal" disabled={pending}>Recevoir un code</button>
        </form>
      </>
    );
  }

  if (step.name === "code") {
    return (
      <>
        <header className="entete"><h1>Consultez vos emails</h1><p className="sous-titre">On a envoyé un code à <strong style={{ color: "var(--encre)" }}>{email}</strong>. Il est valable 10 minutes.</p></header>
        <form {...form(signIn)}>
          <div className="champ">
            <label htmlFor="code">Code à 6 chiffres</label>
            <input className="saisie code" id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={9} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          {alert}
          <button className="btn principal" disabled={pending}>Se connecter</button>
        </form>
        <div className="rang" style={{ justifyContent: "center", gap: 24 }}>
          <button type="button" className="lien" disabled={pending} onClick={() => send(true)}><span aria-live="polite">{resent ? "Code renvoyé" : "Renvoyer un code"}</span></button>
          <button type="button" className="lien" onClick={changeEmail}>Changer d’email</button>
        </div>
      </>
    );
  }

  if (step.name === "ajout") {
    const { toAdd } = step;
    return (
      <>
        <header className="entete"><h1>Ajouter à votre compte&nbsp;?</h1><p className="sous-titre">Sur ce navigateur, avec le pseudo <strong style={{ color: "var(--encre)" }}>{toAdd.pseudo}</strong>&nbsp;:</p></header>
        <ul className="carte lignes" style={{ padding: "4px 14px" }}>
          {toAdd.menus.length > 0 && <li className="repas"><Icon name="menu" size={22} /><span className="plein pile g2"><strong>{several(toAdd.menus.length, "menu")}</strong><span className="note">{toAdd.menus.join(", ")}</span></span></li>}
          {toAdd.recipes > 0 && <li className="repas"><Icon name="recettes" size={22} /><strong>{several(toAdd.recipes, "recette")}</strong></li>}
        </ul>
        <form {...form(signIn)}>
          {alert}
          <button className="btn principal" disabled={pending}>Ajouter et me connecter</button>
          <Link className="lien centre" href="/profil" onClick={() => remember(null)}>Annuler la connexion</Link>
        </form>
      </>
    );
  }

  return (
    <>
      <header className="entete"><h1>Choisissez un pseudo</h1><p className="sous-titre">Il s’affiche à côté des recettes que vous proposez.</p></header>
      <form {...form(signIn)}>
        <div className="champ">
          <label htmlFor="pseudo">Votre pseudo</label>
          <input className="saisie" id="pseudo" autoComplete="nickname" maxLength={40} placeholder="Ex : Camille" value={pseudo} onChange={(e) => setPseudo(e.target.value)} />
        </div>
        {alert}
        <button className="btn principal" disabled={pending}>Continuer</button>
      </form>
    </>
  );
}
