/** What the encrypted vault holds, and how it changes. */

import { NO_HASH, type AuditLine } from "../crypto/audit.ts";
import { random, toBase64, type Bytes, type Json } from "../crypto/bytes.ts";
import { newKeyPair, type KeyPair } from "../crypto/primitives.ts";
import {
  openContent,
  passkeyKey,
  passphraseWrap,
  profileChecksum,
  sealContent,
  unwrapKey,
  wrapKey,
  wrappingKey,
  type Profile,
  type VaultDocument,
} from "../crypto/vault.ts";

/** `ask` waits for a question. `signup` shares when the athlete signs up. */
export type Consent = "ask" | "signup";

/** The own copy of the access log: the head of the chain, and a recent window of its lines. */
export interface AuditCopy {
  public_key: string;
  sequence: number;
  hash: string;
  lines: AuditLine[];
}

/** How many lines of the access log the vault keeps. The head of the chain is always kept. */
const AUDIT_WINDOW = 200;

/** A user key that this vault knows. `compared` is true once the person confirmed its fingerprint. */
export interface Person {
  public_key: string;
  compared: boolean;
}

/** The decrypted vault. It stays in memory. */
export interface Content {
  profile: Profile;
  public_key: string;
  private_key: string;
  salt: string;
  consent: Consent;
  /** Fingerprints of the team keys that this person accepted, by team. */
  trusted: Record<string, string>;
  /** The user keys that this vault trusts, by user id. A vault from before 1.1 has none until migrated. */
  people?: Record<string, Person>;
  audit: AuditCopy;
}

/** A vault that is unlocked. */
export interface OpenVault {
  document: VaultDocument;
  key: Bytes;
  content: Content;
}

function asJson(content: Content): Json {
  return content as unknown as Json;
}

/** Create a vault with new keys. */
export async function createVault(userId: string, passphrase: string): Promise<OpenVault> {
  const key = random(32);
  const pair = await newKeyPair();
  const content: Content = {
    profile: {},
    public_key: pair.publicKey,
    private_key: pair.privateKey,
    salt: toBase64(random(32)),
    consent: "ask",
    trusted: {},
    people: { [userId]: { public_key: pair.publicKey, compared: true } },
    audit: { public_key: "", sequence: 0, hash: NO_HASH, lines: [] },
  };
  const { kdf, wrap } = await passphraseWrap(userId, passphrase, key);
  const head = { user_id: userId, revision: 1, kdf, wraps: [wrap] };
  return { document: await sealContent(head, key, asJson(content)), key, content };
}

async function openWith(
  document: VaultDocument,
  method: "passphrase" | "passkey",
  wrapping: Bytes,
): Promise<OpenVault> {
  const wrap = document.wraps.find((item) => item.method === method);
  if (!wrap) {
    throw new Error("no such way to unlock");
  }
  const key = await unwrapKey(document.user_id, wrap, wrapping);
  return { document, key, content: (await openContent(document, key)) as Content };
}

/** Unlock with the passphrase. */
export async function openWithPassphrase(
  document: VaultDocument,
  passphrase: string,
): Promise<OpenVault> {
  return openWith(document, "passphrase", await wrappingKey(passphrase, document.kdf));
}

/** Unlock with the secret of a passkey. */
export async function openWithPasskey(document: VaultDocument, prf: Bytes): Promise<OpenVault> {
  return openWith(document, "passkey", await passkeyKey(prf));
}

async function next(
  open: OpenVault,
  change: Partial<Pick<VaultDocument, "kdf" | "wraps">>,
  content = open.content,
): Promise<OpenVault> {
  const { user_id, revision, kdf, wraps } = open.document;
  const head = { user_id, revision: revision + 1, kdf, wraps, ...change };
  return { key: open.key, content, document: await sealContent(head, open.key, asJson(content)) };
}

/** Change the content. */
export function withContent(open: OpenVault, change: Partial<Content>): Promise<OpenVault> {
  return next(open, {}, { ...open.content, ...change });
}

/** Replace the passphrase. Passkeys stay. */
export async function withPassphrase(open: OpenVault, passphrase: string): Promise<OpenVault> {
  const { kdf, wrap } = await passphraseWrap(open.document.user_id, passphrase, open.key);
  return next(open, {
    kdf,
    wraps: [wrap, ...open.document.wraps.filter((item) => item.method !== "passphrase")],
  });
}

/** Add or replace the passkey of this account. */
export async function withPasskey(
  open: OpenVault,
  credentialId: string,
  prf: Bytes,
): Promise<OpenVault> {
  const wrap = await wrapKey(
    open.document.user_id,
    "passkey",
    await passkeyKey(prf),
    open.key,
    credentialId,
  );
  return next(open, {
    wraps: [...open.document.wraps.filter((item) => item.method !== "passkey"), wrap],
  });
}

/** Keep the head of the chain and the last lines. The chain is checked from the head, not from the lines. */
export function windowed(copy: AuditCopy): AuditCopy {
  return copy.lines.length > AUDIT_WINDOW
    ? { ...copy, lines: copy.lines.slice(-AUDIT_WINDOW) }
    : copy;
}

/** Number a local vault after the one on the server, to replace it. */
export function after(open: OpenVault, revision: number): Promise<OpenVault> {
  const document = { ...open.document, revision: Math.max(open.document.revision, revision) };
  return next({ ...open, document }, {});
}

/** The key pair of the athlete or admin. */
export function ownKeys(open: OpenVault): KeyPair {
  return { publicKey: open.content.public_key, privateKey: open.content.private_key };
}

/** The checksum that the server compares. */
export function checksum(open: OpenVault): Promise<string> {
  return profileChecksum(open.content.salt, open.content.profile);
}
