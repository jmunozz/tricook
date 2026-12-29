import { z } from "zod";
import { AISLES } from "../domain/aisles";
import { COURSES } from "../domain/courses";
import { UNITS } from "../domain/units";

/**
 * Ce que l'IA doit renvoyer. L'ordre compte : il pilote l'avancement affiché
 * (ingrédients, puis ustensiles, puis étapes).
 */
export const extractionSchema = z.object({
  pages: z
    .array(z.object({ numero: z.number().int(), lisible: z.boolean() }))
    .describe("Une entrée par photo reçue, dans l'ordre. Tableau vide si la source n'est pas une photo."),
  recette_trouvee: z.boolean().describe("Faux si la source ne contient pas de recette avec au moins un ingrédient."),
  titre: z.string(),
  type: z.enum(COURSES),
  personnes: z.number().int().nullable().describe("Nombre de personnes écrit dans la source, sinon null."),
  ingredients: z.array(
    z.object({
      nom: z.string(),
      extrait: z.string().describe("Le passage de la source qui parle de cet ingrédient, recopié mot pour mot."),
      quantite: z.number().nullable(),
      unite: z.enum(UNITS),
      rayon: z.enum(AISLES),
      doute: z.string().nullable().describe("Ce qui n'est pas sûr, en une courte phrase. Null si la lecture est certaine."),
    }),
  ),
  ustensiles: z.array(z.string()),
  etapes: z.array(z.string()),
  doutes: z.array(z.string()).describe("Points incertains qui ne concernent pas un ingrédient précis. Souvent vide."),
});
export type RawExtraction = z.infer<typeof extractionSchema>;
