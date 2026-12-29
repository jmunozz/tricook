/**
 * Parcours complet dans un vrai navigateur, au format téléphone, à deux personnes.
 * L'app tourne en production sur une base neuve ; seule la réponse de l'IA est écrite d'avance.
 *   pnpm build && pnpm test:parcours
 * Avec TEST_DATABASE_URL, le même parcours tourne sur un vrai Postgres, déjà migré.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright-core";
import { curry, curryText, fakeAnthropic, nothing } from "./faux-anthropic";

const PORT = 3123;
const BASE = `http://localhost:${PORT}`;
const SHOTS = "tests/captures";
rmSync(SHOTS, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

let broken = false;
const api = await fakeAnthropic((request) => {
  if (broken) return { status: 400 };
  const content = request.messages[0]!.content;
  const images = content.filter((c) => c.type === "image").length;
  if (images === 1) return { ...nothing, pages: [{ numero: 1, lisible: false }] };
  if (images > 1) return { ...curry, titre: "Tarte aux poireaux", personnes: null, pages: [{ numero: 1, lisible: true }, { numero: 2, lisible: false }], ingredients: [{ nom: "oignon", extrait: "1 oignon", quantite: 1, unite: "piece", rayon: "Fruits et légumes", doute: null }] };
  return content.some((c) => c.text?.includes("crevettes")) ? curry : nothing;
}, 15);

const data = mkdtempSync(join(tmpdir(), "lemenu-"));
const server = spawn("pnpm", ["exec", "next", "start", "-p", String(PORT)], {
  env: { ...process.env, NODE_ENV: "production", PGLITE_DIR: join(data, "base"), DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", COOKIE_HTTP: "1", ANTHROPIC_API_KEY: "cle-de-test", ANTHROPIC_BASE_URL: api.url, APP_URL: "" },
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
/** Capture l'écran entier et vérifie que rien ne déborde en largeur. */
async function look(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 0) problems.push(`${name} déborde de ${wide} px`);
  await page.screenshot({ path: `${SHOTS}/${String(++shot).padStart(2, "0")}-${name}.png`, fullPage: true });
}
const heading = (page: Page, text: string | RegExp) => page.getByRole("heading", { level: 1, name: text }).waitFor();
const step = (text: string) => console.log("·", text);
const spaces = (t: string | null) => (t ?? "").replace(/[\u00a0\u202f]/g, " ");

try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/nouveau`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("Le serveur ne démarre pas.\n" + logs.join(""));
    await new Promise((r) => setTimeout(r, 500));
  }

  step("Alix crée un menu");
  const alix = await phone();
  await alix.goto(BASE);
  await heading(alix, "Nouveau menu");
  await alix.getByRole("button", { name: "Créer le menu" }).click();
  await alix.getByText("Indiquez votre prénom.").waitFor();
  await alix.getByLabel("Votre prénom").fill("Alix");
  assert.equal(await alix.getByRole("alert").filter({ hasText: "prénom" }).count(), 0);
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

  step("Camille rejoint avec le lien");
  await alix.goto(`${menuUrl}/partager`);
  await heading(alix, "Partager le menu");
  await alix.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await alix.getByRole("button", { name: "Copier le lien" }).click();
  await alix.getByText("Lien copié").waitFor();
  const invite = await alix.evaluate(() => navigator.clipboard.readText());
  const camille = await phone();
  await camille.goto(menuUrl);
  await heading(camille, "Nouveau menu"); // Sans invitation, on ne voit rien.
  await camille.goto(invite);
  await camille.getByText("Alix vous invite à composer le menu, du 23 au 25 décembre.").waitFor();
  await look(camille, "rejoindre");
  await camille.getByLabel("Votre prénom").fill("Camille");
  await camille.getByRole("button", { name: "Participer" }).click();
  await camille.waitForURL(menuUrl);
  await heading(camille, "Noël en Cévennes");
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
  await alix.getByLabel("Prénom").fill("Alix M.");
  await alix.getByRole("button", { name: "Enregistrer" }).click();
  await heading(alix, "Alix M.");
  await look(alix, "profil");

  step("Petit écran (320 px)");
  await alix.setViewportSize({ width: 320, height: 640 });
  for (const path of [menuUrl, `${menuUrl}/courses`, `${menuUrl}/sejour/petit-dejeuner`, `${menuUrl}/modifier`, `${recipeUrl}/modifier`, `${BASE}/recettes`, `${BASE}/recettes/nouvelle`]) {
    await alix.goto(path);
    await heading(alix, /./);
    const wide = await alix.evaluate(() => document.documentElement.scrollWidth - 320);
    if (wide > 0) problems.push(`${path} déborde de ${wide} px à 320 px`);
  }

  assert.deepEqual(problems, []);
  console.log("Parcours complet : OK");
} catch (error) {
  console.error(error, "\nProblèmes :", problems, "\nServeur :", logs.join("").slice(-3000));
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS}/echec-${++shot}.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  api.close();
  process.kill(-server.pid!, "SIGTERM");
  rmSync(data, { recursive: true, force: true });
}
process.exit();
