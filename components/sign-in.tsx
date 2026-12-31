"use client";
import { useEffect, useState, useTransition } from "react";
import { sendCode, signInWithCode } from "@/lib/account-actions";
import { attempt } from "@/lib/attempt";

type Step = { name: "email" } | { name: "code" } | { name: "pseudo" };
const KEY = "lemenu:connexion";
const TEN_MINUTES = 10 * 60_000;

function remember(address: string | null) {
  try {
    if (address) localStorage.setItem(KEY, JSON.stringify({ email: address, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch { /* Stockage indisponible. */ }
}

/** Un email, un code à 6 chiffres, et un pseudo si c'est la première fois. */
export function SignIn({ next, known }: { next: string; known: boolean }) {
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
      const answer = await signInWithCode(next, { email, code, pseudo: step.name === "pseudo" ? pseudo : undefined });
      if (answer && "needsPseudo" in answer) {
        setPseudo(answer.needsPseudo);
        setStep({ name: "pseudo" });
        return;
      }
      return answer;
    });
    remember(email);
    setError(failure ?? "");
  });

  const changeEmail = () => { remember(null); setError(""); setStep({ name: "email" }); };
  const form = (submit: () => void) => ({ className: "pile g12", noValidate: true, onChange: () => setError(""), onSubmit: (e: React.FormEvent) => { e.preventDefault(); submit(); } });
  const alert = error && <p className="erreur" role="alert">{error}</p>;

  if (step.name === "email") {
    return (
      <>
        <header className="entete"><h1>Se connecter</h1><p className="sous-titre">On vous envoie un code par email, sans mot de passe.{known && " Vos menus et vos recettes rejoindront votre compte."}</p></header>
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
