// Lets the host's phone send one other phone something that nobody else in the game can read. Every message
// reaches everyone, and a judge is sent the answer.

export interface Keys { pub: string; priv: CryptoKey }
export interface Sealed { key: string; iv: string; data: string }

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const text = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function makeKeys(): Promise<Keys> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
  return { pub: text(await crypto.subtle.exportKey('raw', pair.publicKey)), priv: pair.privateKey };
}

/** The key that only the two of them can work out. */
async function between(mine: CryptoKey, theirs: string): Promise<CryptoKey> {
  const other = await crypto.subtle.importKey('raw', bytes(theirs), CURVE, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, mine, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Locks `value` so that only the holder of the other half of `to` can read it. */
export async function seal(to: string, value: unknown): Promise<Sealed> {
  const from = await makeKeys();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await between(from.priv, to), new TextEncoder().encode(JSON.stringify(value)));
  return { key: from.pub, iv: text(iv), data: text(data) };
}

export async function unseal<T>(mine: Keys, sealed: Sealed): Promise<T> {
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(sealed.iv) }, await between(mine.priv, sealed.key), bytes(sealed.data));
  return JSON.parse(new TextDecoder().decode(data)) as T;
}
