/** Passkeys that can give a stable secret (the WebAuthn PRF extension). */

import { fromBase64, random, toBase64, utf8, type Bytes } from "../crypto/bytes.ts";
import type { VaultDocument } from "../crypto/vault.ts";

const SALT = utf8("skadi/passkey-prf/1");

/** A passkey with its secret. */
interface PasskeySecret {
  credentialId: string;
  prf: Bytes;
}

function secretOf(credential: Credential | null): PasskeySecret {
  const found = credential as PublicKeyCredential | null;
  const first = found?.getClientExtensionResults().prf?.results?.first;
  if (!found || !first) {
    throw new Error("Esta chave de acesso não consegue abrir o cofre. Usa a frase-passe.");
  }
  // A view into a larger buffer has its own offset and length.
  const bytes =
    first instanceof ArrayBuffer
      ? new Uint8Array(first)
      : new Uint8Array(first.buffer as ArrayBuffer, first.byteOffset, first.byteLength);
  return { credentialId: toBase64(new Uint8Array(found.rawId)), prf: new Uint8Array(bytes) };
}

/** Whether this browser has passkeys at all. */
export function passkeysExist(): boolean {
  return "PublicKeyCredential" in window && Boolean(navigator.credentials);
}

/** Ask a known passkey for its secret. */
export async function askPasskey(credentialId: string): Promise<PasskeySecret> {
  return secretOf(
    await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id: fromBase64(credentialId) }],
        userVerification: "required",
        extensions: { prf: { eval: { first: SALT } } },
      },
    }),
  );
}

/** Create a passkey for an account, and return its secret. */
export async function createPasskey(user: {
  id: string;
  email: string;
  alias: string;
}): Promise<PasskeySecret> {
  const created = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: "Skadi" },
      user: { id: utf8(user.id), name: user.email, displayName: user.alias },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      extensions: { prf: { eval: { first: SALT } } },
    },
  })) as PublicKeyCredential | null;
  if (created?.getClientExtensionResults().prf?.results?.first) {
    return secretOf(created);
  }
  // Some devices give the secret only when the passkey is used.
  return askPasskey(toBase64(new Uint8Array(created?.rawId ?? new ArrayBuffer(0))));
}

/** Return the passkey that a vault accepts. */
export function passkeyOf(document: VaultDocument): string | null {
  return document.wraps.find((wrap) => wrap.method === "passkey")?.credential_id ?? null;
}
