/** Web Push: message encryption (RFC 8291, aes128gcm) and VAPID signing (RFC 8292). */
export interface Subscription { endpoint: string; p256dh: string; auth: string }

const enc = new TextEncoder();
const P256 = { name: "ECDH", namedCurve: "P-256" };

export function b64url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function unb64url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function hkdf(salt: BufferSource, ikm: BufferSource, info: BufferSource, bytes: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

export async function encrypt(
  plaintext: string, sub: Pick<Subscription, "p256dh" | "auth">,
  salt = crypto.getRandomValues(new Uint8Array(16)), sender?: CryptoKeyPair,
): Promise<Uint8Array<ArrayBuffer>> {
  const pair = sender ?? (await crypto.subtle.generateKey(P256, true, ["deriveBits"])) as CryptoKeyPair;
  const theirs = unb64url(sub.p256dh);
  const ours = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const algorithm = { name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, P256, false, []) };
  const shared = await crypto.subtle.deriveBits(algorithm as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256);
  const ikm = await hkdf(unb64url(sub.auth), shared, concat(enc.encode("WebPush: info\0"), theirs, ours), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(plaintext), new Uint8Array([2])));
  const header = concat(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours);
  return concat(header, new Uint8Array(body));
}

export interface VapidKeys { VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string }

export async function vapidHeader(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const pub = unb64url(keys.VAPID_PUBLIC_KEY);
  const jwk = { kty: "EC", crv: "P-256", d: keys.VAPID_PRIVATE_KEY, x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)) };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (value: object) => b64url(enc.encode(JSON.stringify(value)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.VAPID_SUBJECT };
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part(claims)}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64url(signature)}, k=${keys.VAPID_PUBLIC_KEY}`;
}

/** Only real push services: the server must not be usable to call arbitrary addresses. */
export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try { url = new URL(endpoint); } catch { return false; }
  return url.protocol === "https:" && !url.port && (
    url.hostname === "fcm.googleapis.com" ||
    [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"].some((h) => url.hostname.endsWith(h)));
}

export async function sendPush(sub: Subscription, message: string, keys: VapidKeys): Promise<number> {
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      authorization: await vapidHeader(sub.endpoint, keys),
      "content-encoding": "aes128gcm", "content-type": "application/octet-stream",
      ttl: "7200", urgency: "normal",
    },
    body: await encrypt(message, sub),
  });
  await res.body?.cancel();
  return res.status;
}
