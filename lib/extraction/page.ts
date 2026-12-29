import "server-only";
import { lookup as dnsLookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { parse, type HTMLElement } from "node-html-parser";
import { Agent, fetch } from "undici";
import { MAX_TEXT } from "./draft";

export type PageResult = { ok: true; text: string; url: string } | { ok: false; reason: "lien-invalide" | "lien-introuvable" | "lien-bloque" };

const TIMEOUT = 10_000;
const MAX_BYTES = 4_000_000;
const MAX_REDIRECTS = 5;

// Le serveur va chercher une adresse choisie par n'importe qui : on lui interdit le réseau interne.
const internal = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) internal.addSubnet(net, bits, "ipv4");

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !internal.check(address, "ipv4");
  if (isIP(address) !== 6) return false;
  // Seules les adresses IPv6 routables (2000::/3) passent, hors plages qui enveloppent de l'IPv4 ou de la documentation.
  const a = address.toLowerCase();
  return /^[23]/.test(a) && !/^(2002:|2001:0?:|2001:db8:|2001::)/.test(a);
}

/** Vérifie l'adresse au moment de la connexion : un nom de domaine ne peut pas changer de cible entre-temps. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 4);
    const list = addresses as { address: string; family: number }[];
    if (list.length === 0 || list.some((a) => !isPublicAddress(a.address))) return callback(new Error("adresse interne refusée"), "", 4);
    if (options.all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
};

const agent = new Agent({ connect: { lookup: publicLookup, timeout: TIMEOUT } });

function checkUrl(input: string, allowLocal: boolean): URL | null {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (allowLocal) return url;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".")) return null;
  return url;
}

/** Récupère une page et n'en garde que le texte utile à la recette. `allowLocal` n'est utilisé que par les tests. */
export async function readPage(input: string, { allowLocal = false } = {}): Promise<PageResult> {
  let url = checkUrl(/^[a-z][a-z0-9+.-]*:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`, allowLocal);
  if (!url) return { ok: false, reason: "lien-invalide" };
  const signal = AbortSignal.timeout(TIMEOUT);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await fetch(url, {
        dispatcher: allowLocal ? undefined : agent,
        redirect: "manual",
        signal,
        headers: {
          accept: "text/html,application/xhtml+xml",
          "accept-language": "fr-FR,fr;q=0.9,en;q=0.5",
          "user-agent": "Mozilla/5.0 (compatible; LeMenu/1.0; lecture de recette à la demande)",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        const next = checkUrl(new URL(location, url).href, allowLocal);
        if (!next) return { ok: false, reason: "lien-bloque" };
        url = next;
        continue;
      }
      if (response.status === 404 || response.status === 410) return { ok: false, reason: "lien-introuvable" };
      const type = response.headers.get("content-type") ?? "";
      if (!response.ok || !/html|text\/plain/i.test(type)) return { ok: false, reason: "lien-bloque" };

      const text = pageToText(decode(await readLimited(response.body), type));
      // Une page vide est une page construite en JavaScript, ou un mur anti-robots.
      return text.length < 80 ? { ok: false, reason: "lien-bloque" } : { ok: true, text, url: url.href };
    }
    return { ok: false, reason: "lien-bloque" };
  } catch (error) {
    const code = (error as { cause?: { code?: string } }).cause?.code;
    return { ok: false, reason: code === "ENOTFOUND" ? "lien-introuvable" : "lien-bloque" };
  }
}

async function readLimited(body: AsyncIterable<Uint8Array> | null): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (body) {
    for await (const chunk of body) {
      chunks.push(chunk);
      size += chunk.byteLength;
      if (size > MAX_BYTES) break;
    }
  }
  return Buffer.concat(chunks);
}

function decode(bytes: Uint8Array, contentType: string): string {
  const head = Buffer.from(bytes.subarray(0, 2048)).toString("latin1");
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Les sites de cuisine décrivent souvent la recette en données structurées : c'est la meilleure source. */
export function pageToText(html: string): string {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: false, noscript: false, pre: true } });
  const structured = root
    .querySelectorAll("script")
    .filter((s) => /ld\+json/i.test(s.getAttribute("type") ?? ""))
    .map((s) => findRecipe(tryJson(s.textContent)))
    .find((r) => r !== null);
  if (structured) return recipeToText(structured).slice(0, MAX_TEXT);

  root.querySelectorAll("script, style, noscript, nav, footer, header nav, aside, form, iframe, svg, template").forEach((e: HTMLElement) => e.remove());
  const main = root.querySelector("article") ?? root.querySelector("main") ?? root.querySelector("body") ?? root;
  const title = clean(root.querySelector("title")?.textContent ?? "");
  const body = main.structuredText.split("\n").map(clean).filter(Boolean).join("\n");
  return `${title}\n${body}`.trim().slice(0, MAX_TEXT);
}

type Json = Record<string, unknown>;

function tryJson(text: string): unknown {
  try {
    return JSON.parse(text.trim().replace(/[\u0000-\u001f]+/g, " "));
  } catch {
    return null;
  }
}

function findRecipe(node: unknown, depth = 0): Json | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findRecipe(child, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const object = node as Json;
  const types = Array.isArray(object["@type"]) ? object["@type"] : [object["@type"]];
  if (types.includes("Recipe") && strings(object.recipeIngredient ?? object.ingredients).length > 0) return object;
  return findRecipe(object["@graph"], depth + 1) ?? findRecipe(object.mainEntity, depth + 1);
}

function strings(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") return [clean(String(value))].filter(Boolean);
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") {
    const o = value as Json;
    return o.itemListElement ? [...strings(o.name), ...strings(o.itemListElement)] : strings(o.text ?? o.name);
  }
  return [];
}

function recipeToText(recipe: Json): string {
  const servings = strings(recipe.recipeYield)[0];
  return [
    strings(recipe.name)[0] ?? "",
    servings ? `Pour : ${servings}` : "",
    strings(recipe.recipeCategory).length ? `Catégorie : ${strings(recipe.recipeCategory).join(", ")}` : "",
    "Ingrédients :",
    ...strings(recipe.recipeIngredient ?? recipe.ingredients).map((i) => `- ${i}`),
    strings(recipe.tool).length ? `Ustensiles : ${strings(recipe.tool).join(", ")}` : "",
    "Préparation :",
    ...strings(recipe.recipeInstructions).map((i) => `- ${i}`),
  ].filter(Boolean).join("\n");
}

/** Retire les balises et les entités qui restent dans les données structurées. */
function clean(text: string): string {
  return parse(text.replace(/<br\s*\/?>/gi, " ")).textContent.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}
