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

/** The bytes of a PKCS #8 key that come before the private scalar of a P-256 key without a public key. */
const BARE_HEAD = Uint8Array.from([
  0x30, 0x41, 0x02, 0x01, 0x00, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x04, 0x27, 0x30, 0x25, 0x02, 0x01,
  0x01, 0x04, 0x20,
]);
const SCALAR_BYTES = 32;

/** Read the length of a DER element, and the number of bytes that hold it. */
function lengthAt(bytes: Bytes, at: number): { length: number; size: number } {
  const first = bytes[at] ?? 0;
  const size = first < 0x80 ? 0 : first & 0x7f;
  if (size > 2) {
    throw new Error("not a private key");
  }
  const digits = Array.from(bytes.slice(at + 1, at + 1 + size));
  return { length: size === 0 ? first : digits.reduce((sum, digit) => sum * 256 + digit, 0), size };
}

/** Read one DER element at `at`: its tag, and where its content starts and ends. */
function element(bytes: Bytes, at: number): { tag: number; start: number; end: number } {
  const { length, size } = lengthAt(bytes, at + 1);
  const start = at + 2 + size;
  if (at + 1 >= bytes.length || start + length > bytes.length) {
    throw new Error("not a private key");
  }
  return { tag: bytes[at] ?? 0, start, end: start + length };
}

/** Return the private scalar of a PKCS #8 key. The public key that may follow it is never read. */
function scalarOf(privateKey: Bytes): Bytes {
  const info = element(privateKey, 0);
  const version = element(privateKey, info.start);
  const algorithm = element(privateKey, version.end);
  const wrapped = element(privateKey, algorithm.end);
  const inner = element(privateKey, wrapped.start);
  const innerVersion = element(privateKey, inner.start);
  const scalar = element(privateKey, innerVersion.end);
  const shape = [info.tag, wrapped.tag, inner.tag, scalar.tag].join();
  if (shape !== "48,4,48,4" || scalar.end - scalar.start !== SCALAR_BYTES) {
    throw new Error("not a P-256 private key");
  }
  return privateKey.slice(scalar.start, scalar.end);
}

/** Rewrite a private key without its public key, so that the platform derives the public key. */
function bare(privateKey: string): Bytes {
  return concat(BARE_HEAD, scalarOf(fromBase64(privateKey)));
}

async function agree(privateKey: string, publicKey: string): Promise<Bytes> {
  const own = await subtle().importKey("pkcs8", bare(privateKey), CURVE, false, ["deriveBits"]);
  const other = await subtle().importKey("raw", fromBase64(publicKey), CURVE, false, []);
  return new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: other }, own, 256));
}

/** Derive the public key of a private key. The public key stored in the file is not trusted. */
export async function publicKeyOf(privateKey: string): Promise<string> {
  const own = await subtle().importKey("pkcs8", bare(privateKey), CURVE, true, ["deriveBits"]);
  const { x, y } = await subtle().exportKey("jwk", own);
  if (!x || !y) {
    throw new Error("not a P-256 private key");
  }
  return toBase64(concat(Uint8Array.of(4), fromBase64(x), fromBase64(y)));
}

function same(left: Bytes, right: Bytes): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

/** Whether a private key belongs to a public key: the derived point is the listed one, and a fresh pair agrees. */
export async function holds(privateKey: string, publicKey: string): Promise<boolean> {
  try {
    if (!same(fromBase64(await publicKeyOf(privateKey)), fromBase64(publicKey))) {
      return false;
    }
    const fresh = await newKeyPair();
    return same(await agree(privateKey, fresh.publicKey), await agree(fresh.privateKey, publicKey));
  } catch {
    return false;
  }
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
