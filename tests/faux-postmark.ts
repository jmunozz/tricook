import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type Email = { From: string; To: string; Subject: string; TextBody: string; MessageStream: string };

/** Imite l'envoi d'emails de Postmark, et garde ce qui est parti. */
export async function fakePostmark(token: string): Promise<{ url: string; sent: Email[]; codeFor: (to: string) => string; broken: boolean; close: () => void }> {
  const sent: Email[] = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const answer = (status: number, data: object) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
    if (req.headers["x-postmark-server-token"] !== token) return answer(401, { ErrorCode: 10, Message: "Bad or missing Server API token." });
    if (fake.broken) return answer(422, { ErrorCode: 406, Message: "Inactive recipient" });
    sent.push(JSON.parse(body) as Email);
    answer(200, { ErrorCode: 0, Message: "OK", MessageID: "1" });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const fake = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/email`, sent, broken: false, close: () => server.close(),
    codeFor: (to: string) => /\d{6}/.exec(sent.findLast((e) => e.To === to)?.TextBody ?? "")?.[0] ?? "",
  };
  return fake;
}
