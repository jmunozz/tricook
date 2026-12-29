import "server-only";
import { headers } from "next/headers";

export async function inviteUrl(token: string): Promise<string> {
  if (process.env.APP_URL) return new URL(`/rejoindre/${token}`, process.env.APP_URL).href;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  return `${h.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}/rejoindre/${token}`;
}
