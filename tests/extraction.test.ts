import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import type { ExtractionEvent } from "@/lib/extraction/draft";
import { extractRecipe, type ExtractionInput } from "@/lib/extraction/extract";
import { isPublicAddress, pageToText, readPage } from "@/lib/extraction/page";
import { toDraft } from "@/lib/extraction/review";
import { curry, curryText, fakeOpenAI, nothing } from "./faux-openai";

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((f) => f()));

async function run(input: ExtractionInput, answer: Parameters<typeof fakeOpenAI>[0]) {
  const api = await fakeOpenAI(answer);
  cleanups.push(api.close);
  process.env.OPENAI_BASE_URL = api.url;
  process.env.OPENAI_API_KEY = "cle-de-test";
  const events: ExtractionEvent[] = [];
  let usage = null;
  for await (const e of extractRecipe(input, (u) => (usage = u))) events.push(e);
  return { events, usage, request: api.requests[0], last: events.at(-1)! };
}

describe("lecture d'une recette", () => {
  it("lit un texte, raconte l'avancement et garde les doutes de l'IA", async () => {
    const { events, usage, request, last } = await run({ kind: "texte", text: curryText }, () => curry);
    expect(events.map((e) => (e.type === "etape" ? e.done : e.type))).toEqual([0, 1, 2, 3, "recette"]);
    expect(usage).toEqual({ inputTokens: 2100, outputTokens: 900 });
    expect(request!.text?.format).toMatchObject({ type: "json_schema", strict: true });
    expect(request!.store).toBe(false);
    expect(request!.instructions).toContain("Tu lis des recettes");
    expect(request!.input[0]!.content[0]!.text).toContain("600 g de crevettes");
    if (last.type !== "recette") throw new Error();
    expect(last.draft.ingredients.filter((i) => i.doubt).map((i) => i.name)).toEqual(["crème liquide", "gingembre"]);
    expect(last.draft.doubts).toEqual([]);
    expect(last.draft.servings).toBe(4);
  });
  it("respecte le type choisi par la personne", async () => {
    const { last } = await run({ kind: "texte", text: curryText, course: "entree" }, () => curry);
    expect(last.type === "recette" && last.draft.course).toBe("entree");
  });
  it("envoie les photos dans l'ordre et signale la page illisible", async () => {
    const photos = [{ mediaType: "image/jpeg" as const, data: "QQ==" }, { mediaType: "image/jpeg" as const, data: "Qg==" }];
    const { last, request } = await run({ kind: "photos", photos }, () => ({ ...curry, pages: [{ numero: 1, lisible: true }, { numero: 2, lisible: false }] }));
    expect(request!.input[0]!.content.filter((c) => c.type === "input_image").map((c) => [c.image_url, c.detail])).toEqual([["data:image/jpeg;base64,QQ==", "original"], ["data:image/jpeg;base64,Qg==", "original"]]);
    expect(last.type === "recette" && last.unreadablePages).toEqual([2]);
  });
  it("distingue photo illisible, absence de recette, réponse coupée et refus", async () => {
    const photo = { kind: "photos" as const, photos: [{ mediaType: "image/jpeg" as const, data: "QQ==" }] };
    expect((await run(photo, () => ({ ...nothing, pages: [{ numero: 1, lisible: false }] }))).last).toEqual({ type: "echec", reason: "photo-illisible", unreadablePages: [1] });
    expect((await run({ kind: "texte", text: "Bonjour" }, () => nothing)).last).toEqual({ type: "echec", reason: "sans-recette" });
    expect((await run({ kind: "texte", text: "x" }, () => ({ stop: "max_output_tokens" }))).last).toEqual({ type: "echec", reason: "trop-long" });
    expect((await run({ kind: "texte", text: "x" }, () => ({ stop: "refusal" }))).last).toEqual({ type: "echec", reason: "sans-recette" });
    expect((await run({ kind: "texte", text: "x" }, () => ({ stop: "content_filter" }))).last).toEqual({ type: "echec", reason: "sans-recette" });
    await expect(run({ kind: "texte", text: "x" }, () => ({ stop: "failed" }))).rejects.toThrow("panne simulée");
  });
});

describe("relecture automatique", () => {
  const one = (over: object) => ({ ...curry, ingredients: [{ ...curry.ingredients[0]!, ...over }] });
  const doubt = (raw: typeof curry, sourceText = curryText) => toDraft(raw, { sourceText }).ingredients[0]!.doubt;

  it("signale ce que l'IA n'a pas signalé", () => {
    expect(doubt(one({}))).toBeNull();
    expect(doubt(one({ nom: "homard", extrait: "2 homards bleus" }))).toMatch(/ne retrouve pas/);
    expect(doubt(one({ quantite: null }))).toBe("Quantité non indiquée.");
    expect(doubt(one({ quantite: 60000 }))).toMatch(/très grande/);
    expect(doubt(one({ quantite: null, nom: "sel", extrait: "sel" }))).toBeNull();
  });
  it("laisse la priorité au doute de l'IA", () => expect(doubt(one({ quantite: null, doute: "Chiffre effacé." }))).toBe("Chiffre effacé."));
  it("signale un nombre de personnes et des étapes absents", () => {
    const d = toDraft({ ...curry, personnes: null, etapes: [] }, {});
    expect(d.servings).toBe(4);
    expect(d.doubts).toHaveLength(2);
  });
  it("réunit un ingrédient cité deux fois", () => {
    const d = toDraft({ ...curry, ingredients: [curry.ingredients[3]!, { ...curry.ingredients[3]!, nom: "oignons", quantite: 1, extrait: "1 oignon" }] }, {});
    expect(d.ingredients).toHaveLength(1);
    expect(d.ingredients[0]!.quantity).toBe(3);
  });
});

describe("lecture d'un lien", () => {
  const jsonLd = `<html><head><title>Site</title><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Dahl &amp; riz","recipeYield":["6","6 personnes"],"recipeIngredient":["300 g de lentilles","1 oignon"],"recipeInstructions":[{"@type":"HowToSection","name":"Cuisson","itemListElement":[{"@type":"HowToStep","text":"Rincer <b>les lentilles</b>."}]}]}]}</script></head><body><p>Pub</p></body></html>`;

  it("préfère les données structurées du site", () => {
    const text = pageToText(jsonLd);
    expect(text).toContain("Dahl & riz");
    expect(text).toContain("Pour : 6");
    expect(text).toContain("- 300 g de lentilles");
    expect(text).toContain("- Rincer les lentilles.");
    expect(text).not.toContain("Pub");
  });
  it("sinon lit le texte de l'article, sans menus ni scripts", () => {
    const text = pageToText(`<html><head><title>Tarte</title></head><body><nav>Accueil</nav><article><h1>Tarte aux poireaux</h1><p>3 poireaux</p><script>var x=1</script></article><footer>Mentions</footer></body></html>`);
    expect(text).toBe("Tarte\nTarte aux poireaux\n3 poireaux");
  });
  it("refuse le réseau interne et les adresses déguisées", async () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "169.254.169.254", "172.20.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "2002:7f00:1::"]) expect([a, isPublicAddress(a)]).toEqual([a, false]);
    for (const a of ["93.184.216.34", "2a00:1450:4007::1"]) expect([a, isPublicAddress(a)]).toEqual([a, true]);
    for (const u of ["http://127.0.0.1/x", "http://localhost/", "http://[::1]/", "http://2130706433/", "https://exemple.fr:8080/", "https://a:b@exemple.fr/", "ftp://exemple.fr/", "javascript:alert(1)", "pas un lien"]) {
      expect([u, await readPage(u)]).toEqual([u, { ok: false, reason: "lien-invalide" }]);
    }
  });
  it("distingue page lue, introuvable et bloquée", async () => {
    const server = createServer((req, res) => {
      if (req.url === "/ok") return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(jsonLd);
      if (req.url === "/saut") return res.writeHead(302, { location: "/ok" }).end();
      if (req.url === "/boucle") return res.writeHead(302, { location: "/boucle" }).end();
      if (req.url === "/robot") return res.writeHead(403, { "content-type": "text/html" }).end("non");
      if (req.url === "/js") return res.writeHead(200, { "content-type": "text/html" }).end("<div id=root></div>");
      if (req.url === "/pdf") return res.writeHead(200, { "content-type": "application/pdf" }).end("x");
      res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    cleanups.push(() => server.close());
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const read = async (path: string) => { const r = await readPage(base + path, { allowLocal: true }); return r.ok ? "lue" : r.reason; };
    expect(await Promise.all(["/ok", "/saut", "/boucle", "/robot", "/js", "/pdf", "/rien"].map(read))).toEqual(["lue", "lue", "lien-bloque", "lien-bloque", "lien-bloque", "lien-bloque", "lien-introuvable"]);
  });
});
