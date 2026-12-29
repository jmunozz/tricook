import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { RawExtraction } from "@/lib/extraction/schema";

export type FakeRequest = {
  model: string; instructions: string; store?: boolean;
  input: { content: { type: string; text?: string; image_url?: string; detail?: string }[] }[];
  text?: { format?: { type: string; strict?: boolean } };
};
type Answer = RawExtraction | { status: number } | { stop: "max_output_tokens" | "content_filter" | "refusal" | "failed" };

/** Imite l'API Responses en continu : le vrai client et le vrai code de lecture tournent, seule la réponse est écrite d'avance. */
export async function fakeOpenAI(answer: (request: FakeRequest) => Answer, delay = 0): Promise<{ url: string; requests: FakeRequest[]; close: () => void }> {
  const requests: FakeRequest[] = [];
  const server: Server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body) as FakeRequest;
    requests.push(request);
    const reply = answer(request);
    if ("status" in reply) {
      res.writeHead(reply.status, { "content-type": "application/json" });
      return res.end(JSON.stringify({ error: { type: "server_error", message: "panne simulée" } }));
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    let sequence = 0;
    const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: sequence++, ...data })}\n\n`);
    const response = (over: object) => ({ response: { id: "resp_1", object: "response", model: request.model, output: [], error: null, incomplete_details: null, usage: { input_tokens: 2100, output_tokens: 900, total_tokens: 3000 }, ...over } });
    const place = { item_id: "msg_1", output_index: 0, content_index: 0 };
    send("response.created", response({ status: "in_progress", usage: null }));
    if ("stop" in reply && reply.stop === "refusal") send("response.refusal.delta", { ...place, delta: "Désolé" });
    else {
      const text = "stop" in reply ? '{"pages":[' : JSON.stringify(reply);
      for (let i = 0; i < text.length; i += 40) {
        send("response.output_text.delta", { ...place, delta: text.slice(i, i + 40), logprobs: [] });
        if (delay) await new Promise((r) => setTimeout(r, delay));
      }
    }
    if ("stop" in reply && reply.stop === "failed") send("response.failed", response({ status: "failed", error: { code: "server_error", message: "panne simulée" } }));
    else if ("stop" in reply && reply.stop !== "refusal") send("response.incomplete", response({ status: "incomplete", incomplete_details: { reason: reply.stop } }));
    else send("response.completed", response({ status: "completed" }));
    res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests, close: () => server.close() };
}

const ing = (nom: string, extrait: string, quantite: number | null, unite: "g" | "ml" | "piece", rayon: RawExtraction["ingredients"][number]["rayon"], doute: string | null = null) => ({ nom, extrait, quantite, unite, rayon, doute });

/** La recette des maquettes. */
export const curryText = `Curry de crevettes pour 4
600 g de crevettes, 300 g de riz, une petite brique de crème, 2 oignons, 2 c. à soupe de pâte de curry, un morceau de gingembre, 1/2 citron vert, sel.
Cuire le riz. Faire dorer l'oignon et le gingembre dans la sauteuse. Ajouter la pâte de curry puis les crevettes, 4 minutes. Verser la crème et le jus de citron, laisser frémir 5 minutes.`;

export const curry: RawExtraction = {
  pages: [], recette_trouvee: true, titre: "Curry de crevettes", type: "plat", personnes: 4,
  ingredients: [
    ing("crevettes", "600 g de crevettes", 600, "g", "Viandes et poissons"),
    ing("riz", "300 g de riz", 300, "g", "Épicerie salée"),
    ing("crème liquide", "une petite brique de crème", 200, "ml", "Crèmerie", "Une petite brique : on a compté 200 ml."),
    ing("oignon", "2 oignons", 2, "piece", "Fruits et légumes"),
    ing("pâte de curry", "2 c. à soupe de pâte de curry", 30, "g", "Épicerie salée"),
    ing("gingembre", "un morceau de gingembre", 30, "g", "Fruits et légumes", "Un morceau : on a compté 30 g."),
    ing("citron vert", "1/2 citron vert", 0.5, "piece", "Fruits et légumes"),
    ing("sel", "sel", null, "g", "Épicerie salée"),
  ],
  ustensiles: ["sauteuse", "casserole"],
  etapes: ["Cuire le riz dans une casserole d'eau salée.", "Faire dorer l'oignon émincé et le gingembre dans la sauteuse.", "Ajouter la pâte de curry, puis les crevettes, 4 minutes.", "Verser la crème et le jus de citron vert, puis laisser frémir 5 minutes."],
  doutes: [],
};
export const nothing: RawExtraction = { pages: [], recette_trouvee: false, titre: "", type: "plat", personnes: null, ingredients: [], ustensiles: [], etapes: [], doutes: [] };
