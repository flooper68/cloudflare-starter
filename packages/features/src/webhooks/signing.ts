const encoder = new TextEncoder();
async function mac(key: BufferSource, message: string) {
  const material = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", material, encoder.encode(message));
}

function base64(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

/** Standard Webhooks v1. The endpoint key is domain separated from every other use of the app secret. */
export async function webhookSigner(
  secret: string,
  endpoint: { id: string; keyVersion: string }
) {
  const key = await mac(
    encoder.encode(secret),
    `starter:webhooks:v1:${endpoint.id}:${endpoint.keyVersion}`
  );
  return {
    secret: `whsec_${base64(key)}`,
    async headers(id: string, time: Date, body: string) {
      const timestamp = String(Math.floor(time.getTime() / 1000));
      const signature = await mac(key, `${id}.${timestamp}.${body}`);
      return {
        "content-type": "application/json",
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": `v1,${base64(signature)}`,
      };
    },
  };
}
