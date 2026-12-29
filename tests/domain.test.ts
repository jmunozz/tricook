import { describe, expect, it } from "vitest";
import { guessAisle } from "@/lib/domain/aisles";
import { dateRange, dayName, daysBetween, isDate, slotName } from "@/lib/domain/dates";
import { buildShoppingList, resolveCheck, type Need } from "@/lib/domain/shopping";
import { ingredientKey } from "@/lib/domain/text";
import { formatQuantity, fromInput, parseQuantity, roundForPurchase, scale, toInput } from "@/lib/domain/units";

const s = (t: string) => t.replace(/\u00a0/g, " ");

describe("quantités", () => {
  it("lit les saisies françaises", () => {
    expect(parseQuantity("0,5")).toBe(0.5);
    expect(parseQuantity("1/2")).toBe(0.5);
    expect(parseQuantity("1 200")).toBe(1200);
    expect(parseQuantity("")).toBeNull();
    expect(parseQuantity("un peu")).toBeNull();
    expect(parseQuantity("1/0")).toBeNull();
    expect(parseQuantity("-3")).toBeNull();
  });
  it("affiche en unités d'achat", () => {
    expect(s(formatQuantity(1200, "g"))).toBe("1,2 kg");
    expect(s(formatQuantity(3000, "ml"))).toBe("3 l");
    expect(s(formatQuantity(0.5, "piece"))).toBe("0,5 pièce");
    expect(s(formatQuantity(1.5, "piece"))).toBe("1,5 pièce");
    expect(s(formatQuantity(4, "piece"))).toBe("4 pièces");
    expect(formatQuantity(null, "g")).toBe("");
  });
  it("fait l'aller-retour avec le litre", () => {
    expect(fromInput("3", "l")).toEqual({ quantity: 3000, unit: "ml" });
    expect(toInput(3000, "ml")).toEqual({ quantity: "3", unit: "l" });
    expect(toInput(0.5, "piece")).toEqual({ quantity: "0,5", unit: "piece" });
  });
  it("adapte au nombre de personnes comme dans la maquette", () => {
    expect(scale(600, "g", 4, 8)).toBe(1200);
    expect(scale(200, "ml", 4, 8)).toBe(400);
    expect(scale(0.5, "piece", 4, 8)).toBe(1);
    expect(scale(null, "g", 4, 8)).toBeNull();
    expect(scale(333, "g", 4, 4)).toBe(333);
    expect(scale(1, "piece", 8, 1)).toBe(0.5);
    expect(scale(100, "g", 3, 8)).toBe(270);
  });
  it("n'achète jamais moins que le besoin", () => {
    expect(roundForPurchase(2.5, "piece")).toBe(3);
    expect(roundForPurchase(3, "piece")).toBe(3);
    expect(roundForPurchase(261, "g")).toBe(270);
  });
});

describe("noms et rayons", () => {
  it("rapproche singulier, pluriel et accents", () => {
    expect(ingredientKey("Pommes de terre")).toBe(ingredientKey("pomme de terre"));
    expect(ingredientKey("Poireaux")).toBe(ingredientKey("poireau"));
    expect(ingredientKey("Œufs")).toBe(ingredientKey("oeuf"));
    expect(ingredientKey("riz")).not.toBe(ingredientKey("rillettes"));
  });
  it("range les produits saisis à la main", () => {
    const cases: Record<string, string> = {
      pain: "Boulangerie", lait: "Crèmerie", "lait de coco": "Épicerie salée", café: "Épicerie sucrée", beurre: "Crèmerie",
      olives: "Épicerie salée", "jus de pomme": "Boissons", comté: "Crèmerie", "huile d'olive": "Épicerie salée",
      "essuie-tout": "Maison", "pommes de terre": "Fruits et légumes", crevettes: "Viandes et poissons", "éponges": "Maison",
      "chocolat noir": "Épicerie sucrée", "petits pois surgelés": "Surgelés", "blancs de poulet": "Viandes et poissons", zgloub: "Autres",
      oignon: "Fruits et légumes", vinaigre: "Épicerie salée", œufs: "Crèmerie",
    };
    for (const [name, aisle] of Object.entries(cases)) expect([name, guessAisle(name)]).toEqual([name, aisle]);
  });
});

describe("dates", () => {
  it("écrit les plages comme sur les maquettes", () => {
    expect(dateRange("2026-12-23", "2026-12-27")).toBe("23 au 27 décembre");
    expect(dateRange("2026-12-30", "2027-01-02")).toBe("30 décembre au 2 janvier");
    expect(dateRange("2026-12-24", "2026-12-24")).toBe("24 décembre");
    expect(dateRange("2027-08-01", "2027-08-21")).toBe("1er au 21 août");
    expect(dayName("2026-12-23")).toBe("Mercredi 23");
    expect(dayName("2027-01-01")).toBe("Vendredi 1er");
    expect(slotName("2026-12-23", "soir")).toBe("Mercredi 23, soir");
  });
  it("énumère les jours et refuse les dates impossibles", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toHaveLength(4);
    expect(daysBetween("2026-12-27", "2026-12-23")).toEqual([]);
    expect(isDate("2026-02-30")).toBe(false);
  });
});

describe("liste de courses", () => {
  const need = (name: string, quantity: number | null, unit: Need["unit"], source: string): Need => ({ name, quantity, unit, source, aisle: "Fruits et légumes" });
  const needs = [need("oignon", 4, "piece", "Curry"), need("Oignons", 2, "piece", "Poulet"), need("carottes", 1000, "g", "Poulet"), need("sel", null, "g", "Curry")];

  it("additionne les recettes et cite les sources", () => {
    const list = buildShoppingList(needs, [], []);
    const onion = list.aisles[0]!.items.find((i) => i.label === "oignon")!;
    expect(s(onion.quantity)).toBe("6 pièces");
    expect(onion.detail).toBe("Curry, Poulet");
    expect(list.total).toBe(3);
  });
  it("retire ce qu'on a au placard et ajoute ce qui manque", () => {
    const list = buildShoppingList(needs, [{ name: "Sel", have: true, aisle: "Épicerie salée" }, { name: "essuie-tout", have: false, aisle: "Maison" }], []);
    const labels = list.aisles.flatMap((a) => a.items.map((i) => i.label));
    expect(labels).not.toContain("sel");
    expect(labels).toContain("essuie-tout");
  });
  it("montre un complément quand le besoin grandit après avoir coché", () => {
    const checks = [{ key: "carotte|g", quantity: 1000 }];
    const list = buildShoppingList([...needs, need("carotte", 200, "g", "Soupe")], [], checks);
    const carrots = list.aisles[0]!.items.filter((i) => i.key.startsWith("carotte"));
    expect(carrots.map((i) => [s(i.quantity), i.checked])).toEqual([["1 kg", true], ["+ 200 g", false]]);
    expect(s(carrots[1]!.detail)).toBe("Complément : 1 kg déjà dans le chariot");
    expect(resolveCheck([...needs, need("carotte", 200, "g", "Soupe")], [], "carotte|g+", true)?.check).toEqual({ key: "carotte|g", quantity: 1200 });
  });
  it("garde coché quand le besoin diminue", () => {
    const list = buildShoppingList(needs, [], [{ key: "carotte|g", quantity: 1500 }]);
    expect(list.done).toBe(1);
    expect(list.total).toBe(3);
  });
  it("ne double pas un produit demandé avec et sans quantité", () => {
    const list = buildShoppingList([need("citron", null, "g", "Thé"), need("citron", 2, "piece", "Tarte")], [], []);
    expect(list.total).toBe(1);
    expect(list.aisles[0]!.items[0]!.detail).toBe("Tarte, Thé");
  });
});
