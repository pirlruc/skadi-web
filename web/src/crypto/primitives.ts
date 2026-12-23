/** The few operations of the Web Crypto API that the protocol uses. */

import { concat, fromBase64, random, toBase64, type Bytes } from "./bytes.ts";

const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
const subtle = () => crypto.subtle;

/** An encrypted value with its nonce, in base64url. */
interface Locked {
  iv: string;
  ciphertext: string;
}

/** A message sealed to a public key. */
export interface Sealed extends Locked {
  version: 1;
  ephemeral_key: string;
}

/** A key pair as the protocol stores it. */
export interface KeyPair {
  publicKey: string;
  /** PKCS #8 in base64url. */
  privateKey: string;
}

async function aesKey(raw: Bytes): Promise<CryptoKey> {
  return subtle().importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Encrypt with AES-256-GCM and a new nonce. Tests pass a known nonce. */
export async function lock(
  key: Bytes,
  plaintext: Bytes,
  bound: Bytes,
  iv: Bytes = random(12),
): Promise<Locked> {
  const algorithm = { name: "AES-GCM", iv, additionalData: bound };
  const sealed = await subtle().encrypt(algorithm, await aesKey(key), plaintext);
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(sealed)) };
}

/** Decrypt with AES-256-GCM. A wrong key or a changed context fails. */
export async function unlock(key: Bytes, locked: Locked, bound: Bytes): Promise<Bytes> {
  const algorithm = { name: "AES-GCM", iv: fromBase64(locked.iv), additionalData: bound };
  const opened = await subtle().decrypt(
    algorithm,
    await aesKey(key),
    fromBase64(locked.ciphertext),
  );
  return new Uint8Array(opened);
}

/** Derive 32 bytes with HKDF and SHA-256. */
export async function hkdf(secret: Bytes, salt: Bytes, info: Bytes): Promise<Bytes> {
  const key = await subtle().importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, 256),
  );
}

/** Hash with SHA-256. */
export async function sha256(value: Bytes): Promise<Bytes> {
  return new Uint8Array(await subtle().digest("SHA-256", value));
}

/** Authenticate with HMAC and SHA-256. */
export async function hmac(secret: Bytes, value: Bytes): Promise<Bytes> {
  const key = await subtle().importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return new Uint8Array(await subtle().sign("HMAC", key, value));
}

/** Check an ECDSA signature. */
export async function verify(publicKey: string, value: Bytes, signature: string): Promise<boolean> {
  const curve = { name: "ECDSA", namedCurve: "P-256" };
  const key = await subtle().importKey("raw", fromBase64(publicKey), curve, false, ["verify"]);
  return subtle().verify({ name: "ECDSA", hash: "SHA-256" }, key, fromBase64(signature), value);
}

/** Create a P-256 key pair. */
export async function newKeyPair(): Promise<KeyPair> {
  const pair = await subtle().generateKey(CURVE, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await subtle().exportKey("raw", pair.publicKey));
  const privateKey = new Uint8Array(await subtle().exportKey("pkcs8", pair.privateKey));
  return { publicKey: toBase64(publicKey), privateKey: toBase64(privateKey) };
}

async function agree(privateKey: string, publicKey: string): Promise<Bytes> {
  const own = await subtle().importKey("pkcs8", fromBase64(privateKey), CURVE, false, [
    "deriveBits",
  ]);
  const other = await subtle().importKey("raw", fromBase64(publicKey), CURVE, false, []);
  return new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: other }, own, 256));
}

/** Known values for a test. Real messages use neither twice. */
interface Once {
  pair: KeyPair;
  iv: Bytes;
}

/** Seal a message so that only the owner of a public key can read it. */
export async function seal(
  receiver: string,
  plaintext: Bytes,
  bound: Bytes,
  once?: Once,
): Promise<Sealed> {
  const own = once?.pair ?? (await newKeyPair());
  const salt = concat(fromBase64(own.publicKey), fromBase64(receiver));
  const key = await hkdf(await agree(own.privateKey, receiver), salt, bound);
  const locked = await lock(key, plaintext, bound, once?.iv);
  return { version: 1, ephemeral_key: own.publicKey, ...locked };
}

/** Open a message that was sealed to the own public key. */
export async function unseal(own: KeyPair, message: Sealed, bound: Bytes): Promise<Bytes> {
  if (message.version !== 1) {
    throw new Error("unknown version of a sealed message");
  }
  const salt = concat(fromBase64(message.ephemeral_key), fromBase64(own.publicKey));
  const key = await hkdf(await agree(own.privateKey, message.ephemeral_key), salt, bound);
  return unlock(key, message, bound);
}
