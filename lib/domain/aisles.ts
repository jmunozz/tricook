import { normalize } from "./text";

export const AISLES = [
  "Fruits et légumes",
  "Viandes et poissons",
  "Crèmerie",
  "Boulangerie",
  "Épicerie salée",
  "Épicerie sucrée",
  "Surgelés",
  "Boissons",
  "Maison",
  "Autres",
] as const;
export type Aisle = (typeof AISLES)[number];

export const isAisle = (v: unknown): v is Aisle => AISLES.includes(v as Aisle);

// Sert aux produits saisis à la main. L'IA classe elle-même les ingrédients qu'elle lit.
const WORDS: [Aisle, string][] = [
  // Expressions d'abord : elles l'emportent sur les mots isolés.
  ["Épicerie salée", "pate de curry|lait de coco|creme de coco|huile|vinaigre|sauce soja|sauce|bouillon|concentre de tomate|tomates pelees|coulis|pulpe de tomate|pois chiches|haricots rouges|farine de ble noir|noix de muscade|pate de sesame|beurre de cacahuete|thon en boite|sel|poivre|moutarde|mayonnaise|ketchup|olives?|capres|cornichons?|chips|cacahuetes?|pistaches?"],
  ["Épicerie sucrée", "sucre vanille|sucre|compote|confiture|miel|chocolat|farine|levure|cacao|cafe|the|tisane|infusion|biscuits?|gateaux secs|cereales|muesli|sirop d erable|poudre d amandes|amandes en poudre|pepites|vanille|maizena|pate a tartiner"],
  ["Boissons", "jus d?|jus|eau|eau gazeuse|limonade|soda|cola|vin|biere|cidre|champagne|sirop|pastis|rhum|aperitif"],
  ["Crèmerie", "creme fraiche|creme liquide|creme|lait|beurre|yaourts?|fromages?|fromage blanc|mozzarella|parmesan|comte|emmental|gruyere|feta|chevre|ricotta|mascarpone|camembert|brie|roquefort|cheddar|reblochon|oeufs?|petit suisse|margarine"],
  ["Viandes et poissons", "poulet|boeuf|porc|veau|agneau|canard|dinde|lapin|pintade|chapon|foie gras|steak|roti|saucisses?|merguez|chipolatas?|lardons?|jambon|saucisson|chorizo|bacon|pate de campagne|rillettes|saumon|cabillaud|lieu|thon|truite|bar|dorade|sardines?|maquereau|crevettes?|gambas|moules?|huitres?|calamars?|poisson|viande|coquilles? saint jacques"],
  ["Boulangerie", "pain|pain de mie|baguettes?|brioche|croissants?|pains? au chocolat|pate feuilletee|pate brisee|pate sablee"],
  ["Épicerie salée", "riz|pates|spaghettis?|penne|tagliatelles?|semoule|boulgour|quinoa|lentilles?|haricots secs|polenta|couscous|curry|cumin|paprika|curcuma|cannelle|gingembre moulu|herbes de provence|epices?|conserves?|crackers|biscuits aperitifs|tofu"],
  ["Surgelés", "surgeles?|glaces?|sorbet|petits pois surgeles"],
  ["Maison", "essuie tout|papier toilette|sopalin|eponges?|liquide vaisselle|lessive|sacs? poubelle|savon|allumettes|papier cuisson|papier aluminium|film alimentaire|serviettes?|piles?|bougies?|charbon|tablettes? lave vaisselle"],
  ["Fruits et légumes", "ail|oignons?|echalotes?|cebettes?|carottes?|pommes? de terre|patates? douces?|poireaux?|courgettes?|aubergines?|poivrons?|tomates?|concombres?|salades?|laitue|roquette|epinards?|brocolis?|chou|choux|chou fleur|champignons?|haricots verts|petits pois|navets?|betteraves?|celeri|fenouil|radis|avocats?|potiron|potimarron|butternut|courge|endives?|asperges?|artichauts?|mais|gingembre|citronnelle|piments?|persil|coriandre|basilic|menthe|ciboulette|thym|romarin|laurier|aneth|estragon|citrons?|citrons? verts?|oranges?|clementines?|mandarines?|pommes?|poires?|bananes?|mangues?|ananas|fraises?|framboises?|myrtilles?|raisins?|kiwis?|peches?|abricots?|melons?|pasteques?|cerises?|prunes?|figues?|grenades?|fruits?|legumes?|noix|noisettes?|amandes?|chataignes?|marrons?"],
];

const RULES = WORDS.map(([aisle, words]) => ({ aisle, test: new RegExp(`^(?:${words})(?: |$)`) }));
const LOOSE = WORDS.map(([aisle, words]) => ({ aisle, test: new RegExp(`(?:^| )(?:${words})(?: |$)`) }));

/** Rayon probable d'un produit d'après son nom ; « Autres » si on ne sait pas. */
export function guessAisle(name: string): Aisle {
  const n = normalize(name);
  if (/ surgele/.test(` ${n}`)) return "Surgelés";
  return (RULES.find((r) => r.test.test(n)) ?? LOOSE.find((r) => r.test.test(n)))?.aisle ?? "Autres";
}
