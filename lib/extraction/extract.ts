import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { Course } from "../domain/courses";
import { MAX_TEXT, type ExtractionEvent } from "./draft";
import { readPage } from "./page";
import { SYSTEM_PROMPT } from "./prompt";
import { toDraft } from "./review";
import { extractionSchema } from "./schema";

export type Photo = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };
export type ExtractionInput = { course?: Course } & (
  | { kind: "texte"; text: string }
  | { kind: "lien"; url: string }
  | { kind: "photos"; photos: Photo[] }
);
export type Usage = { inputTokens: number; outputTokens: number };

export const extractionModel = () => process.env.EXTRACTION_MODEL || "gpt-6.2-sol";

type Content = OpenAI.Responses.ResponseInputMessageContentList;

/** Lit une recette et raconte l'avancement au fil de la réponse. */
export async function* extractRecipe(input: ExtractionInput, onUsage: (usage: Usage) => void, signal?: AbortSignal): AsyncGenerator<ExtractionEvent> {
  yield { type: "etape", done: 0 };

  let sourceText: string | undefined;
  let sourceUrl: string | null = null;
  let content: Content;

  if (input.kind === "photos") {
    content = [
      ...input.photos.flatMap((photo, i): Content => [
        { type: "input_text", text: `Photo ${i + 1} :` },
        // « original » : pas de réduction, pour ne pas perdre les petits caractères ni l'écriture manuscrite.
        { type: "input_image", detail: "original", image_url: `data:${photo.mediaType};base64,${photo.data}` },
      ]),
      { type: "input_text", text: "Lis la recette écrite sur ces photos. Les photos sont les pages d'une même recette, dans l'ordre." },
    ];
  } else {
    if (input.kind === "lien") {
      const page = await readPage(input.url);
      if (!page.ok) return yield { type: "echec", reason: page.reason };
      sourceText = page.text;
      sourceUrl = page.url;
    } else {
      sourceText = input.text.slice(0, MAX_TEXT);
    }
    const origin = input.kind === "lien" ? "le texte d'une page web" : "un texte collé ou écrit par la personne";
    content = [{ type: "input_text", text: `Voici ${origin}.\n\n<source>\n${sourceText}\n</source>\n\nLis la recette qu'il contient.` }];
  }

  const client = new OpenAI({ maxRetries: 2, timeout: 90_000 });
  const stream = await client.responses.create(
    {
      model: extractionModel(),
      instructions: SYSTEM_PROMPT,
      input: [{ role: "user", content }],
      reasoning: { effort: "medium" },
      max_output_tokens: 16_000, // La réflexion du modèle compte dedans.
      text: { format: zodTextFormat(extractionSchema, "recette") },
      store: false, // Sans cela, OpenAI garderait la réponse 30 jours dans l'historique du compte.
      stream: true,
    },
    { signal },
  );

  // Chaque partie est finie quand la clé de la suivante commence à s'écrire.
  let json = "";
  let done: 0 | 1 | 2 = 0;
  let refused = false;
  let final: OpenAI.Responses.Response | null = null;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      json += event.delta;
      const now = /"etapes"\s*:/.test(json) ? 2 : /"ustensiles"\s*:/.test(json) ? 1 : 0;
      if (now > done) yield { type: "etape", done: (done = now) };
    } else if (event.type === "response.refusal.delta") {
      refused = true;
    } else if (event.type === "response.completed" || event.type === "response.incomplete") {
      final = event.response;
    } else if (event.type === "response.failed") {
      throw new Error(event.response.error?.message ?? "réponse en échec");
    } else if (event.type === "error") {
      throw new Error(event.message);
    }
  }

  if (!final) throw new Error("réponse interrompue");
  if (final.usage) onUsage({ inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens });
  if (refused || final.incomplete_details?.reason === "content_filter") return yield { type: "echec", reason: "sans-recette" };
  if (final.status === "incomplete") return yield { type: "echec", reason: "trop-long" };

  const parsed = extractionSchema.safeParse(tryParse(json));
  if (!parsed.success) return yield { type: "echec", reason: "indisponible" };

  const raw = parsed.data;
  const count = input.kind === "photos" ? input.photos.length : 0;
  const unreadablePages = raw.pages.filter((p) => !p.lisible && p.numero >= 1 && p.numero <= count).map((p) => p.numero);
  const draft = toDraft(raw, { sourceText, sourceUrl, course: input.course });

  if (!raw.recette_trouvee || draft.ingredients.length === 0) {
    return yield unreadablePages.length ? { type: "echec", reason: "photo-illisible", unreadablePages } : { type: "echec", reason: "sans-recette" };
  }
  yield { type: "etape", done: 3 };
  yield { type: "recette", draft, unreadablePages };
}

function tryParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
