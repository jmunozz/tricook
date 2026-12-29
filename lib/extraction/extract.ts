import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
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

export const extractionModel = () => process.env.EXTRACTION_MODEL || "claude-sonnet-5-6";

// On n'envoie que le schéma : on valide nous-mêmes, pour distinguer une réponse coupée d'une panne.
const FORMAT = { type: "json_schema" as const, schema: zodOutputFormat(extractionSchema).schema };

type Content = Anthropic.Messages.ContentBlockParam[];

/** Lit une recette et raconte l'avancement au fil de la réponse. */
export async function* extractRecipe(input: ExtractionInput, onUsage: (usage: Usage) => void, signal?: AbortSignal): AsyncGenerator<ExtractionEvent> {
  yield { type: "etape", done: 0 };

  let sourceText: string | undefined;
  let sourceUrl: string | null = null;
  let content: Content;

  if (input.kind === "photos") {
    content = [
      ...input.photos.flatMap((photo, i): Content => [
        { type: "text", text: `Photo ${i + 1} :` },
        { type: "image", source: { type: "base64", media_type: photo.mediaType, data: photo.data } },
      ]),
      { type: "text", text: "Lis la recette écrite sur ces photos. Les photos sont les pages d'une même recette, dans l'ordre." },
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
    content = [{ type: "text", text: `Voici ${origin}.\n\n<source>\n${sourceText}\n</source>\n\nLis la recette qu'il contient.` }];
  }

  const client = new Anthropic({ maxRetries: 2, timeout: 90_000 });
  const stream = client.messages.stream(
    {
      model: extractionModel(),
      max_tokens: 12_000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      output_config: { format: FORMAT },
    },
    { signal },
  );

  // Chaque partie est finie quand la clé de la suivante commence à s'écrire.
  let json = "";
  let done: 0 | 1 | 2 = 0;
  for await (const event of stream) {
    if (event.type !== "content_block_delta" || event.delta.type !== "text_delta") continue;
    json += event.delta.text;
    const now = /"etapes"\s*:/.test(json) ? 2 : /"ustensiles"\s*:/.test(json) ? 1 : 0;
    if (now > done) yield { type: "etape", done: (done = now) };
  }

  const message = await stream.finalMessage();
  onUsage({ inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens });
  if (message.stop_reason === "max_tokens") return yield { type: "echec", reason: "trop-long" };
  if (message.stop_reason === "refusal") return yield { type: "echec", reason: "sans-recette" };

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
