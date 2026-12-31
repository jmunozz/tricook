/**
 * Parcours complet dans un vrai navigateur, au format téléphone, à deux personnes.
 * L'app tourne en production sur une base neuve ; seuls l'IA et l'envoi d'emails sont imités.
 *   pnpm build && pnpm test:parcours
 * Avec TEST_DATABASE_URL, le même parcours tourne sur un vrai Postgres, vide.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { curry, curryText, fakeOpenAI, nothing } from "./faux-openai";
import { fakePostmark } from "./faux-postmark";

const PORT = 3123;
const BASE = `http://localhost:${PORT}`;
const SHOTS = "tests/captures";
rmSync(SHOTS, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

let broken = false;
const api = await fakeOpenAI((request) => {
  if (broken) return { status: 400 };
  const content = request.input[0]!.content;
  const images = content.filter((c) => c.type === "input_image").length;
  if (images === 1) return { ...nothing, pages: [{ numero: 1, lisible: false }] };
  if (images > 1) return { ...curry, titre: "Tarte aux poireaux", personnes: null, pages: [{ numero: 1, lisible: true }, { numero: 2, lisible: false }], ingredients: [{ nom: "oignon", extrait: "1 oignon", quantite: 1, unite: "piece", rayon: "Fruits et légumes", doute: null }] };
  return content.some((c) => c.text?.includes("crevettes")) ? curry : nothing;
}, 15);
const mail = await fakePostmark("jeton-de-test");

const data = mkdtempSync(join(tmpdir(), "lemenu-"));
const server = spawn("pnpm", ["start"], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: "production", PGLITE_DIR: join(data, "base"), DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", COOKIE_HTTP: "1", OPENAI_API_KEY: "cle-de-test", OPENAI_BASE_URL: api.url, APP_URL: "", POSTMARK_TOKEN: "jeton-de-test", POSTMARK_URL: mail.url, EMAIL_FROM: "LeMenu <bonjour@exemple.fr>" },
  stdio: ["ignore", "pipe", "pipe"], detached: true,
});
const logs: string[] = [];
server.stdout.on("data", (d) => logs.push(String(d)));
server.stderr.on("data", (d) => logs.push(String(d)));

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
const problems: string[] = [];
let shot = 0;

async function phone(): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "fr-FR", hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`${page.url()} : ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/status of (400|401|404)/.test(m.text())) problems.push(`${page.url()} : ${m.text()}`); });
  return page;
}
/** Les seuls écrans sans bouton utilisateur : la page d'accueil, là où l'on s'identifie, et la page publique d'un menu. */
const WITHOUT_USER = /^\/(|identification|connexion|menu\/(?!inconnu)[\w-]+)$/;
/** Capture l'écran entier, vérifie que rien ne déborde en largeur et que le bouton utilisateur est là où il faut. */
async function look(page: Page, name: string) {
  const expected = WITHOUT_USER.test(new URL(page.url()).pathname) ? 0 : 1;
  if ((await page.locator(".barre .profil").count()) !== expected) problems.push(`${name} : bouton utilisateur ${expected ? "absent" : "en trop"}`);
  await page.evaluate(() => document.fonts.ready);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 0) problems.push(`${name} déborde de ${wide} px`);
  await page.screenshot({ path: `${SHOTS}/${String(++shot).padStart(2, "0")}-${name}.png`, fullPage: true });
}
const heading = (page: Page, text: string | RegExp) => page.getByRole("heading", { level: 1, name: text }).waitFor();
const lastCode = new Map<string, number>();
/** Demande un code et le saisit. Le même email n'en reçoit qu'un toutes les 30 secondes. */
async function connect(page: Page, email: string) {
  await heading(page, "Se connecter");
  await page.waitForTimeout(Math.max(0, (lastCode.get(email) ?? 0) + 30_500 - Date.now()));
  await page.getByLabel("Votre email").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();
  await heading(page, "Consultez vos emails");
  lastCode.set(email, Date.now());
  await page.getByLabel("Code à 6 chiffres").fill(mail.codeFor(email));
  await page.getByRole("button", { name: "Se connecter" }).click();
}
const step = (text: string) => console.log("·", text);
const spaces = (t: string | null) => (t ?? "").replace(/[\u00a0\u202f]/g, " ");

try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/api/sante`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("Le serveur ne démarre pas.\n" + logs.join(""));
    await new Promise((r) => setTimeout(r, 500));
  }

  step("Alix crée un menu");
  const alix = await phone();
  await alix.goto(BASE);
  await heading(alix, /On mange quoi/);
  await look(alix, "accueil");
  await alix.getByRole("link", { name: "Se connecter" }).click();
  await heading(alix, "Se connecter");
  await alix.getByRole("link", { name: "Retour" }).click();
  await alix.getByRole("link", { name: "Créer un menu" }).last().click();
  await heading(alix, "Qui êtes-vous ?");
  assert.equal(alix.url(), `${BASE}/identification?suite=%2Fnouveau`);
  await look(alix, "identification");
  for (const [path, next] of [["/nouveau", "%2Fnouveau"], ["/recettes", "%2Frecettes"], ["/profil", "%2Fprofil"]]) {
    await alix.goto(BASE + path);
    await alix.waitForURL(`${BASE}/identification?suite=${next}`); // Rien ne se fait sans être identifié.
  }
  await alix.goto(`${BASE}/nouveau`);
  await alix.getByRole("button", { name: "Continuer" }).click();
  await alix.getByText("Choisissez un pseudo.").waitFor();
  await alix.getByLabel("Votre pseudo").fill("Alix");
  await alix.getByRole("button", { name: "Continuer" }).click();
  await heading(alix, "Nouveau menu");
  await alix.getByRole("button", { name: "Créer le menu" }).click();
  await alix.getByText("Donnez un nom au menu.").waitFor();
  await alix.getByLabel("Nom du menu").fill("Noël en Cévennes");
  await alix.getByLabel("Du", { exact: true }).fill("2026-12-23");
  await alix.getByLabel("Au", { exact: true }).fill("2026-12-25");
  await alix.getByRole("button", { name: "Mercredi 23, midi" }).click();
  await alix.getByText("5 repas à prévoir").waitFor();
  await alix.getByLabel("Combien de personnes ?").fill("8");
  await look(alix, "nouveau-menu");
  await alix.getByRole("button", { name: "Créer le menu" }).click();
  await heading(alix, "Votre menu est créé");
  await look(alix, "menu-cree");
  await alix.getByRole("link", { name: "Voir le menu" }).click();
  await heading(alix, "Noël en Cévennes");
  await alix.getByText("Aucun repas prévu sur 5").waitFor();
  await look(alix, "menu-vide");
  const menuUrl = alix.url();
  await alix.goto(BASE); // Une fois identifié, l'accueil mène au menu en cours.
  await alix.waitForURL(menuUrl);

  step("Texte : lecture, doutes, validation");
  await alix.getByRole("link", { name: /Soir/ }).first().click();
  await heading(alix, "Mercredi 23, soir");
  await look(alix, "creneau-vide");
  await alix.getByRole("link", { name: "Proposer une recette" }).click();
  await heading(alix, "Proposer une recette");
  await alix.getByLabel("Collez le texte ou décrivez la recette").fill(curryText);
  await look(alix, "proposer");
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "On lit la recette");
  await alix.locator("li.fait").first().waitFor();
  await look(alix, "lecture");
  await heading(alix, "La recette est prête");
  await alix.getByRole("button", { name: "Vérifier la recette" }).click();
  await heading(alix, "On a bien compris ?");
  await alix.getByText("2 points à vérifier").waitFor();
  assert.equal(await alix.locator(".quantite.douteux").count(), 2);
  await look(alix, "verifier");
  await alix.reload();
  await heading(alix, "On a bien compris ?"); // Le brouillon survit au rechargement.
  await alix.getByLabel("Quantité de crème liquide").fill("250");
  await alix.getByText("1 point à vérifier").waitFor();
  await alix.getByLabel("Quantité de crème liquide").fill("beaucoup");
  await alix.getByRole("button", { name: "Valider la recette" }).click();
  await alix.getByText("n’est pas un nombre").waitFor();
  await alix.getByLabel("Quantité de crème liquide").fill("250");
  await alix.getByRole("button", { name: "Valider la recette" }).click();
  await heading(alix, "Mercredi 23, soir");
  await alix.getByText("1 recette proposée").waitFor();
  await look(alix, "creneau");
  await alix.getByRole("link", { name: "Ajouter une autre recette" }).click();
  await heading(alix, "Proposer une recette"); // Et le brouillon validé est bien oublié.

  step("Échecs : pas de recette, lien refusé, panne, photo illisible");
  await alix.getByLabel("Collez le texte ou décrivez la recette").fill("Bonjour, à demain !");
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "On ne trouve pas de recette");
  await alix.getByRole("button", { name: "Compléter le texte" }).click();
  await alix.getByRole("tab", { name: "Lien" }).click();
  await alix.getByLabel("Lien de la recette").fill("http://169.254.169.254/latest");
  await look(alix, "lien");
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "Ce lien ne marche pas");
  await look(alix, "echec-lien");
  await alix.getByRole("button", { name: "Coller le texte" }).click();
  broken = true;
  await alix.getByLabel("Collez le texte ou décrivez la recette").fill(curryText);
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "La lecture n’a pas abouti");
  broken = false;
  await alix.getByRole("button", { name: "Proposer une recette" }).click();
  await alix.getByRole("tab", { name: "Photos" }).click();
  const photo = { name: "page.png", mimeType: "image/png", buffer: await alix.screenshot() };
  await alix.locator("input[type=file]").setInputFiles(photo);
  await alix.getByText("Page 1").waitFor();
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "La photo est illisible");
  await alix.getByText("Reprendre la photo").waitFor();
  await alix.getByRole("button", { name: "Proposer une recette" }).click();
  await alix.locator("input[type=file]").setInputFiles(photo);
  await alix.getByText("Page 2").waitFor();
  await look(alix, "photos");
  await alix.getByRole("button", { name: "Créer la recette" }).click();
  await heading(alix, "La photo est illisible");
  await look(alix, "echec-photo");
  await alix.getByRole("button", { name: "Continuer sans cette page" }).click();
  await alix.getByText("Le nombre de personnes n'est pas indiqué").waitFor();
  await alix.getByRole("button", { name: "Valider la recette" }).click();
  await alix.getByText("2 recettes proposées").waitFor();
  await alix.getByRole("link", { name: /Curry de crevettes/ }).click();
  await heading(alix, "Curry de crevettes");
  const recipe = spaces(await alix.locator("main").innerText());
  for (const t of ["Quantités adaptées pour 8 personnes", "1,2 kg", "500 ml", "1 pièce"]) assert.ok(recipe.includes(t), `« ${t} » manque sur la recette`);
  await alix.getByRole("button", { name: /Favorite/ }).click();
  await alix.locator('[aria-pressed="true"]').waitFor();
  await look(alix, "recette");
  const recipeUrl = alix.url();

  step("Camille lit la page publique, puis collabore");
  await alix.goto(`${menuUrl}/partager`);
  await heading(alix, "Partager le menu");
  await look(alix, "partager");
  await alix.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await alix.getByRole("button", { name: "Copier le lien" }).click();
  await alix.getByText("Lien copié").waitFor();
  const publicUrl = await alix.evaluate(() => navigator.clipboard.readText());
  assert.match(publicUrl, /\/menu\/[\w-]+$/);
  const camille = await phone();
  await camille.goto(menuUrl);
  await camille.waitForURL(publicUrl); // Sans collaborer, on ne voit que la page publique.
  await camille.goto(publicUrl.replace("/menu/", "/rejoindre/"));
  await camille.waitForURL(publicUrl); // Les anciens liens marchent encore.
  await heading(camille, "Noël en Cévennes");
  await camille.getByText("Curry de crevettes").waitFor();
  assert.equal(await camille.getByRole("navigation").count(), 0);
  await look(camille, "menu-public");
  await camille.getByRole("button", { name: "Collaborer à ce menu" }).click();
  await heading(camille, "Qui êtes-vous ?");
  await camille.getByText("Noël en Cévennes").waitFor();
  await look(camille, "identification-collaborer");
  await camille.getByLabel("Votre pseudo").fill("Camille");
  await camille.getByRole("button", { name: "Continuer" }).click();
  await camille.waitForURL(menuUrl);
  await heading(camille, "Noël en Cévennes");
  await camille.goBack();
  await camille.goto(publicUrl);
  await camille.getByRole("link", { name: "Ouvrir le menu" }).click();
  await camille.waitForURL(menuUrl);
  assert.equal(await camille.getByRole("link", { name: /modifier le nom/ }).count(), 0);
  await camille.goto(`${menuUrl}/modifier`);
  await heading(camille, "Noël en Cévennes"); // Réservé à la créatrice.
  await camille.goto(recipeUrl);
  await heading(camille, "Curry de crevettes");
  assert.equal(await camille.getByRole("link", { name: "Modifier" }).count(), 0);
  await camille.getByRole("link", { name: "Créneau" }).click();
  await heading(camille, "Mercredi 23, soir");
  assert.equal(await camille.getByRole("button", { name: /Retirer/ }).count(), 0);

  step("Produits du séjour et liste de courses");
  await alix.goto(`${menuUrl}/sejour/petit-dejeuner`);
  await alix.getByRole("button", { name: "Ajouter un produit" }).click();
  await alix.getByLabel("Produit", { exact: true }).fill("lait");
  await alix.getByLabel("Quantité de lait").fill("3");
  await alix.getByLabel("Unité de lait").selectOption("l");
  await look(alix, "petit-dejeuner");
  await alix.getByRole("link", { name: "Menu" }).first().click(); // On part avant la fin de la pause.
  await alix.getByText("lait", { exact: true }).waitFor();
  await alix.goto(`${menuUrl}/sejour/placard`);
  for (const [name, have] of [["sel", true], ["essuie-tout", false]] as const) {
    await alix.getByRole("button", { name: "Ajouter un produit" }).click();
    await alix.getByLabel("Produit", { exact: true }).last().fill(name);
    if (have) await alix.getByLabel(`On a déjà ${name}`).check();
  }
  await alix.waitForTimeout(1200);
  await look(alix, "placard");
  await camille.goto(`${menuUrl}/courses`);
  await heading(camille, "Courses");
  const shopping = spaces(await camille.locator("main").innerText());
  // 2 oignons pour 4 et 1 pour 4, à 8 personnes : 6 pièces.
  for (const t of ["6 pièces", "Curry de crevettes, Tarte aux poireaux", "1,2 kg", "3 l", "essuie-tout", "4 repas restent à choisir"]) assert.ok(shopping.includes(t), `« ${t} » manque sur les courses`);
  assert.ok(!/^sel$/m.test(shopping), "le sel du placard ne devrait pas être à acheter");
  await camille.getByRole("checkbox", { name: /oignon/ }).check();
  await camille.getByText(/^1 sur/).waitFor();
  await camille.waitForTimeout(500);
  await look(camille, "courses");

  step("Un changement apparaît chez l'autre sans recharger, et rien ne se recharge pour rien");
  await camille.goto(menuUrl);
  await heading(camille, "Noël en Cévennes");
  await camille.waitForLoadState("networkidle");
  const requests: string[] = [];
  camille.on("request", (q) => requests.push(new URL(q.url()).pathname));
  const comeBack = () => camille.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
  await comeBack();
  await camille.waitForTimeout(800);
  assert.deepEqual(requests, [`/api/menus/${menuUrl.split("/").at(-1)}/revision`]);
  await alix.goto(`${menuUrl}/sejour/apero`);
  await alix.getByRole("button", { name: "Ajouter un produit" }).click();
  await alix.getByLabel("Produit", { exact: true }).fill("olives");
  await alix.waitForTimeout(1200);
  await comeBack();
  await camille.getByText("olives", { exact: true }).waitFor();
  camille.removeAllListeners("request");
  await camille.goto(`${menuUrl}/courses`);

  step("Un complément apparaît quand le besoin grandit");
  await alix.goto(`${menuUrl}/modifier`);
  await alix.getByLabel("Combien de personnes ?").fill("12");
  await alix.getByRole("button", { name: "Mercredi 23, soir" }).click();
  await alix.getByText("2 recettes seront retirées du menu").waitFor();
  await look(alix, "modifier-menu");
  await alix.getByRole("button", { name: "Mercredi 23, soir" }).click();
  await alix.getByRole("button", { name: "Enregistrer" }).click();
  await alix.getByText("12 personnes").waitFor();
  await camille.reload();
  await camille.getByText(/Complément : 6.pièces déjà dans le chariot/).waitFor();
  assert.ok(spaces(await camille.locator("main").innerText()).includes("+ 3 pièces"));

  step("Mes recettes, réemploi, modification, retrait");
  await alix.getByRole("link", { name: "Recettes" }).click();
  await alix.getByText("2 recettes").waitFor();
  await look(alix, "mes-recettes");
  await alix.getByRole("button", { name: "Favorites uniquement" }).click();
  await alix.getByText("1 favorite").waitFor();
  await alix.getByRole("link", { name: "Ajouter au menu" }).click();
  await heading(alix, "Ajouter au menu");
  await look(alix, "choisir-repas");
  await alix.getByRole("button", { name: "Ajouter à ce repas" }).click();
  await heading(alix, "Jeudi 24, midi");
  await alix.getByRole("link", { name: /Curry de crevettes/ }).click();
  await alix.getByRole("link", { name: "Modifier" }).click();
  await heading(alix, "Modifier la recette");
  await alix.getByLabel("Recette", { exact: true }).fill("Curry de gambas");
  await look(alix, "modifier-recette");
  await alix.getByRole("button", { name: "Enregistrer" }).click();
  await heading(alix, "Curry de gambas");
  await alix.getByRole("link", { name: "Créneau" }).click();
  await alix.getByRole("button", { name: "Retirer Curry de gambas" }).click();
  await look(alix, "retirer");
  await alix.getByRole("group").getByRole("button", { name: "Retirer", exact: true }).click();
  await alix.getByText("Aucune recette proposée").waitFor();
  await alix.getByRole("link", { name: "Proposer une recette" }).click();
  await alix.getByRole("tab", { name: "Enregistrées" }).click();
  await look(alix, "enregistrees");
  await alix.getByRole("button", { name: /Tarte aux poireaux/ }).click();
  await alix.getByText("1 recette proposée").waitFor();

  step("Menu rempli, aperçu, profil");
  await alix.goto(menuUrl);
  await alix.getByText("2 repas prévus sur 5").waitFor();
  await look(alix, "menu");
  await alix.getByRole("link", { name: "Aperçu" }).click();
  await alix.getByText("Menu en cours : 3 repas restent à choisir").waitFor();
  await look(alix, "apercu");
  await alix.goto(`${BASE}/profil`);
  await heading(alix, "Alix");
  await alix.getByLabel("Pseudo").fill("Alix M.");
  await alix.getByRole("button", { name: "Enregistrer" }).click();
  await heading(alix, "Alix M.");
  await alix.getByText("Non connecté").waitFor();
  await look(alix, "profil");

  step("Alix se connecte : tout ce qui a été fait avec le pseudo suit");
  await alix.getByRole("link", { name: "Se connecter" }).click();
  await heading(alix, "Se connecter");
  await look(alix, "connexion");
  await alix.getByLabel("Votre email").fill("alix@");
  await alix.getByRole("button", { name: "Recevoir un code" }).click();
  await alix.getByText("Cet email n’a pas l’air complet.").waitFor();
  mail.broken = true;
  await alix.getByLabel("Votre email").fill("Alix@Exemple.fr");
  await alix.getByRole("button", { name: "Recevoir un code" }).click();
  await alix.getByText("L’email n’est pas parti.").waitFor();
  mail.broken = false;
  await alix.getByRole("button", { name: "Recevoir un code" }).click();
  await heading(alix, "Consultez vos emails");
  lastCode.set("alix@exemple.fr", Date.now());
  await look(alix, "code");
  await alix.getByRole("button", { name: "Renvoyer un code" }).click();
  await alix.getByText("Attendez 30 secondes").waitFor();
  const code = mail.codeFor("alix@exemple.fr");
  assert.equal(mail.sent.at(-1)!.From, "LeMenu <bonjour@exemple.fr>");
  await alix.goto(`${BASE}/connexion`); // Le téléphone a fermé l'app pendant la lecture des emails.
  await heading(alix, "Consultez vos emails");
  await alix.getByLabel("Code à 6 chiffres").fill(code === "123456" ? "654321" : "123456");
  await alix.getByRole("button", { name: "Se connecter" }).click();
  await alix.getByText("Ce code ne correspond pas.").waitFor();
  await alix.getByLabel("Code à 6 chiffres").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await alix.getByRole("button", { name: "Se connecter" }).click();
  await heading(alix, "Ajouter à votre compte ?");
  await alix.getByText("1 menu", { exact: true }).waitFor();
  await alix.getByText("2 recettes", { exact: true }).waitFor();
  await look(alix, "ajouter-au-compte");
  await alix.getByRole("link", { name: "Annuler la connexion" }).click(); // Rien ne bouge : on garde son pseudo.
  await alix.getByText("Non connecté").waitFor();
  await alix.getByText("Noël en Cévennes").waitFor();
  await alix.getByRole("link", { name: "Se connecter" }).click();
  await connect(alix, "alix@exemple.fr");
  await alix.getByRole("button", { name: "Ajouter et me connecter" }).click();
  await alix.getByText("Connecté", { exact: true }).waitFor();
  await alix.getByText("alix@exemple.fr").waitFor();
  await look(alix, "profil-connecte");

  step("Sur un autre appareil : un menu créé avec un pseudo rejoint le compte");
  const laptop = await phone();
  await laptop.goto(BASE);
  await laptop.getByRole("link", { name: "Créer un menu" }).first().click();
  await laptop.getByLabel("Votre pseudo").fill("Alix ordi");
  await laptop.getByRole("button", { name: "Continuer" }).click();
  await laptop.getByLabel("Nom du menu").fill("Nouvel an");
  await laptop.getByLabel("Du", { exact: true }).fill("2026-12-31");
  await laptop.getByLabel("Combien de personnes ?").fill("4");
  await laptop.getByRole("button", { name: "Créer le menu" }).click();
  await heading(laptop, "Votre menu est créé");
  await laptop.goto(`${BASE}/profil`);
  await laptop.getByRole("link", { name: "Se connecter" }).click();
  await connect(laptop, "alix@exemple.fr");
  await heading(laptop, "Ajouter à votre compte ?");
  await laptop.getByText("Alix ordi").waitFor();
  await laptop.getByText("Nouvel an").waitFor();
  await laptop.getByRole("button", { name: "Ajouter et me connecter" }).click();
  await heading(laptop, "Alix M."); // Le pseudo du compte l'emporte.
  await laptop.getByText("Noël en Cévennes").waitFor();
  await laptop.getByText("Nouvel an").waitFor();
  await laptop.goto(`${BASE}/recettes`);
  await laptop.getByText("2 recettes").waitFor();
  await alix.reload();
  await alix.getByText("Nouvel an").waitFor();

  step("Avec un pseudo tout neuf, rien à ajouter : pas de question");
  const tablet = await phone();
  await tablet.goto(`${BASE}/nouveau`);
  await tablet.getByLabel("Votre pseudo").fill("Tablette");
  await tablet.getByRole("button", { name: "Continuer" }).click();
  await heading(tablet, "Nouveau menu");
  await tablet.goto(`${BASE}/connexion`);
  await connect(tablet, "alix@exemple.fr");
  await heading(tablet, "Alix M.");

  step("Se déconnecter, puis revenir");
  await laptop.goto(`${BASE}/profil`);
  await laptop.getByRole("button", { name: "Se déconnecter" }).click();
  await heading(laptop, "Qui êtes-vous ?");
  await laptop.goto(`${BASE}/recettes`);
  await laptop.getByRole("link", { name: "Se connecter" }).click();
  await connect(laptop, "alix@exemple.fr");
  await heading(laptop, "Mes recettes");
  assert.equal(await alix.goto(`${BASE}/recettes`).then((r) => new URL(r!.url()).pathname), "/recettes"); // L'autre appareil reste connecté.

  step("Sacha collabore en créant son compte directement");
  const sacha = await phone();
  await sacha.goto(publicUrl);
  await sacha.getByRole("button", { name: "Collaborer à ce menu" }).click();
  await sacha.getByRole("link", { name: "Se connecter" }).click();
  await connect(sacha, "sacha.d@exemple.fr");
  await heading(sacha, "Choisissez un pseudo");
  assert.equal(await sacha.getByLabel("Votre pseudo").inputValue(), "Sacha");
  await look(sacha, "premier-pseudo");
  await sacha.getByRole("button", { name: "Continuer" }).click();
  await sacha.waitForURL(menuUrl);

  step("Petit écran (320 px)");
  await alix.setViewportSize({ width: 320, height: 640 });
  for (const path of [menuUrl, `${menuUrl}/courses`, `${menuUrl}/sejour/petit-dejeuner`, `${menuUrl}/modifier`, recipeUrl, `${recipeUrl}/modifier`, `${menuUrl}/cree`, publicUrl, `${BASE}/profil`, `${BASE}/recettes`, `${BASE}/recettes/nouvelle`]) {
    await alix.goto(path);
    await heading(alix, /./);
    const wide = await alix.evaluate(() => document.documentElement.scrollWidth - 320);
    if (wide > 0) problems.push(`${path} déborde de ${wide} px à 320 px`);
  }
  await alix.goto(recipeUrl);
  await look(alix, "recette-320");
  const stranger = await phone();
  await stranger.setViewportSize({ width: 320, height: 640 });
  for (const path of [BASE, `${BASE}/connexion`]) {
    await stranger.goto(path);
    await heading(stranger, /./);
    await look(stranger, "petit-ecran");
  }
  await stranger.goto(`${BASE}/menu/inconnu`);
  await heading(stranger, "Page introuvable");
  await look(stranger, "introuvable");

  assert.deepEqual(problems, []);
  console.log("Parcours complet : OK");
} catch (error) {
  console.error(error, "\nProblèmes :", problems, "\nServeur :", logs.join("").slice(-3000));
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS}/echec-${++shot}.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  api.close();
  mail.close();
  process.kill(-server.pid!, "SIGTERM");
  rmSync(data, { recursive: true, force: true });
}
process.exit();
