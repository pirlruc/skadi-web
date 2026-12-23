/** The encrypted vault document: keys, wraps, and content. */

import { argon2id } from "hash-wasm";

import type { components } from "../api/schema.d.ts";
import {
  canonical,
  context,
  fromBase64,
  prefix,
  random,
  text,
  toBase64,
  utf8,
  type Bytes,
  type Json,
} from "./bytes.ts";
import { hkdf, hmac, lock, unlock } from "./primitives.ts";

type Schemas = components["schemas"];
export type VaultDocument = Schemas["VaultBackup"];
export type FieldName = Schemas["FieldName"];
/** Values of the athlete. A missing value is left out. */
export type Profile = Partial<Record<FieldName, string>>;
type Wrap = Schemas["Wrap"];

export const MIN_PASSPHRASE = 12;
const MEMORY_KIB = 65_536;
const PASSES = 3;
const MAX_LANES = 16;

/** Derive the key that wraps the vault key. */
export async function wrappingKey(passphrase: string, kdf: VaultDocument["kdf"]): Promise<Bytes> {
  const enough =
    kdf.memory_kib >= MEMORY_KIB &&
    kdf.memory_kib <= 1_048_576 &&
    kdf.passes >= PASSES &&
    kdf.passes <= 10 &&
    kdf.lanes >= 1 &&
    kdf.lanes <= MAX_LANES;
  if (kdf.name !== "argon2id" || !enough) {
    throw new Error("these derivation parameters are not allowed");
  }
  const raw = await argon2id({
    password: utf8(passphrase.normalize("NFKC")),
    salt: fromBase64(kdf.salt),
    memorySize: kdf.memory_kib,
    iterations: kdf.passes,
    parallelism: kdf.lanes,
    hashLength: 32,
    outputType: "binary",
  });
  return new Uint8Array(raw);
}

/** Derive the wrapping key from the output of a passkey. */
export function passkeyKey(prf: Bytes): Promise<Bytes> {
  return hkdf(prf, new Uint8Array(), utf8("skadi/passkey/1"));
}

function wrapContext(userId: string, method: Wrap["method"]): Bytes {
  return context("skadi/vault-key/1", userId, method);
}

/** Wrap the vault key with one way to unlock it. */
export async function wrapKey(
  userId: string,
  method: Wrap["method"],
  wrapping: Bytes,
  vaultKey: Bytes,
  credentialId?: string,
): Promise<Wrap> {
  const locked = await lock(wrapping, vaultKey, wrapContext(userId, method));
  return credentialId ? { method, credential_id: credentialId, ...locked } : { method, ...locked };
}

/** Unwrap the vault key. A wrong passphrase fails. */
export function unwrapKey(userId: string, wrap: Wrap, wrapping: Bytes): Promise<Bytes> {
  return unlock(wrapping, wrap, wrapContext(userId, wrap.method));
}

function contentContext(userId: string, revision: number): Bytes {
  return context("skadi/vault/1", userId, revision);
}

/** What a new passphrase produces. */
export async function passphraseWrap(
  userId: string,
  passphrase: string,
  vaultKey: Bytes,
): Promise<{ kdf: VaultDocument["kdf"]; wrap: Wrap }> {
  const salt = toBase64(random(16));
  const kdf = { name: "argon2id", memory_kib: MEMORY_KIB, passes: PASSES, lanes: 1, salt } as const;
  return {
    kdf,
    wrap: await wrapKey(userId, "passphrase", await wrappingKey(passphrase, kdf), vaultKey),
  };
}

/** Encrypt the content of a vault for one revision. */
export async function sealContent(
  head: Pick<VaultDocument, "user_id" | "revision" | "kdf" | "wraps">,
  vaultKey: Bytes,
  content: Json,
): Promise<VaultDocument> {
  const locked = await lock(
    vaultKey,
    utf8(canonical(content)),
    contentContext(head.user_id, head.revision),
  );
  return { format: "skadi/vault", version: 1, ...head, ...locked };
}

/** Decrypt the content of a vault. */
export async function openContent(document: VaultDocument, vaultKey: Bytes): Promise<unknown> {
  if (document.format !== "skadi/vault" || document.version !== 1) {
    throw new Error("unknown version of a vault");
  }
  const opened = await unlock(
    vaultKey,
    document,
    contentContext(document.user_id, document.revision),
  );
  return JSON.parse(text(opened)) as unknown;
}

/** Return the salted checksum that tells another device that its copy is old. */
export async function profileChecksum(salt: string, profile: Profile): Promise<string> {
  const value = new Uint8Array([...prefix("skadi/profile/1"), ...utf8(canonical(profile as Json))]);
  return toBase64(await hmac(fromBase64(salt), value));
}
