import { and, count, eq, gte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { extractions } from "@/lib/db/schema";
import { COURSES, type Course } from "@/lib/domain/courses";
import { MAX_PHOTOS, type ExtractionEvent } from "@/lib/extraction/draft";
import { extractionModel, extractRecipe, type ExtractionInput, type Photo } from "@/lib/extraction/extract";
import { getPerson } from "@/lib/session";

export const maxDuration = 120;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_PHOTO_BYTES = 5_000_000;
const limit = (value: string | undefined, fallback: number) => (value && Number.isFinite(Number(value)) ? Number(value) : fallback);

/** Reçoit un texte, un lien ou des photos ; renvoie l'avancement puis la recette, une ligne JSON par événement. */
export async function POST(request: Request) {
  const person = await getPerson();
  if (!person) return new Response(null, { status: 401 });
  const input = await readInput(request);
  if (!input) return new Response(null, { status: 400 });

  const db = await getDb();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = gte(extractions.createdAt, since);
  const [[all], [mine]] = await Promise.all([
    db.select({ n: count() }).from(extractions).where(recent),
    db.select({ n: count() }).from(extractions).where(and(recent, eq(extractions.personId, person.id))),
  ]);
  if (all!.n >= limit(process.env.EXTRACTION_MAX_PAR_JOUR, 200) || mine!.n >= limit(process.env.EXTRACTION_MAX_PAR_PERSONNE, 40)) {
    return respond(async (send) => send({ type: "echec", reason: "plafond" }));
  }

  const [log] = await db.insert(extractions).values({ personId: person.id, source: input.kind, model: extractionModel() }).returning({ id: extractions.id });
  const update = (values: Partial<typeof extractions.$inferInsert>) => db.update(extractions).set(values).where(eq(extractions.id, log!.id));

  return respond(async (send) => {
    let outcome = "interrompue";
    let usage = {};
    try {
      for await (const event of extractRecipe(input, (u) => (usage = u), request.signal)) {
        if (event.type === "recette") outcome = "recette";
        if (event.type === "echec") outcome = event.reason;
        send(event);
      }
    } catch (error) {
      if (!request.signal.aborted) {
        outcome = "indisponible";
        console.error("Lecture de recette impossible :", error instanceof Error ? error.message : error);
        send({ type: "echec", reason: "indisponible" });
      }
    } finally {
      await update({ outcome, ...usage });
    }
  });
}

function respond(run: (send: (event: ExtractionEvent) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  let open = true;
  const stream = new ReadableStream({
    async start(controller) {
      await run((event) => { if (open) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n")); });
      if (open) controller.close();
    },
    cancel() { open = false; },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

async function readInput(request: Request): Promise<ExtractionInput | null> {
  const form = await request.formData().catch(() => null);
  if (!form) return null;
  const chosen = form.get("type");
  const course = COURSES.includes(chosen as Course) ? (chosen as Course) : undefined;
  const text = form.get("texte");
  if (typeof text === "string" && text.trim()) return { kind: "texte", text, course };
  const url = form.get("lien");
  if (typeof url === "string" && url.trim()) return { kind: "lien", url, course };

  const files = form.getAll("photo").filter((f): f is File => f instanceof File);
  if (files.length === 0 || files.length > MAX_PHOTOS) return null;
  const photos: Photo[] = [];
  for (const file of files) {
    const mediaType = PHOTO_TYPES.find((t) => t === file.type);
    if (!mediaType || file.size > MAX_PHOTO_BYTES) return null;
    photos.push({ mediaType, data: Buffer.from(await file.arrayBuffer()).toString("base64") });
  }
  return { kind: "photos", photos, course };
}
