import { redirect } from "next/navigation";

/** Adresse gardée pendant l'identification. On y arrive seulement en revenant en arrière. */
export default async function Collaborate({ params }: { params: Promise<{ token: string }> }) {
  redirect(`/menu/${(await params).token}`);
}
