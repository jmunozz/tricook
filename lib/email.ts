import "server-only";

const configured = () => Boolean(process.env.POSTMARK_TOKEN && process.env.EMAIL_FROM);

/** Sans service d'envoi, la connexion par email reste fermée en ligne. En développement, l'email s'affiche dans le terminal. */
export const canSendEmail = () => configured() || process.env.NODE_ENV !== "production";

export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<boolean> {
  if (!configured()) {
    if (process.env.NODE_ENV === "production") return false;
    console.log(`\n— Email à ${to} —\n${subject}\n\n${text}\n`);
    return true;
  }
  try {
    const response = await fetch(process.env.POSTMARK_URL ?? "https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", "X-Postmark-Server-Token": process.env.POSTMARK_TOKEN! },
      body: JSON.stringify({ From: process.env.EMAIL_FROM, To: to, Subject: subject, TextBody: text, MessageStream: "outbound" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    const problem = (await response.json().catch(() => null)) as { ErrorCode?: number; Message?: string } | null;
    console.error("Email refusé par Postmark :", response.status, problem?.ErrorCode, problem?.Message);
  } catch (error) {
    console.error("Email non envoyé :", error instanceof Error ? error.message : error);
  }
  return false;
}
