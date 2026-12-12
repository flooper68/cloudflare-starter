import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { webhookSigner } from "./signing";

it("signs raw body bytes per Standard Webhooks and separates keys by endpoint and rotation", async () => {
  const endpoint = { id: "e1", keyVersion: "v1" };
  const signer = await webhookSigner("app", endpoint);
  expect(signer.secret).toMatch(/^whsec_/);
  const body = JSON.stringify({ name: "Příliš" });
  const now = new Date(1771234567000);
  const signature = createHmac(
    "sha256",
    Buffer.from(signer.secret.slice(6), "base64")
  )
    .update(`msg.1771234567.${body}`)
    .digest("base64");
  expect(await signer.headers("msg", now, body)).toMatchObject({
    "webhook-id": "msg",
    "webhook-timestamp": "1771234567",
    "webhook-signature": `v1,${signature}`,
  });
  expect(
    (await webhookSigner("app", { ...endpoint, id: "e2" })).secret
  ).not.toBe(signer.secret);
  expect(
    (await webhookSigner("app", { ...endpoint, keyVersion: "v2" })).secret
  ).not.toBe(signer.secret);
});
