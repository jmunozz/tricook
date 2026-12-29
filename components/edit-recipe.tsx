"use client";
import { updateRecipe } from "@/lib/actions";
import type { RecipeDraft } from "@/lib/extraction/draft";
import { RecipeForm } from "./recipe-form";

export function EditRecipe({ id, draft, backTo }: { id: string; draft: RecipeDraft; backTo: string }) {
  return <RecipeForm draft={draft} submitLabel="Enregistrer" onSubmit={(input) => updateRecipe(id, backTo, input)} />;
}
