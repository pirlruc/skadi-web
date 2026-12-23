/** The `.vault` file. It is the encrypted document, so it can be stored anywhere. */

import type { VaultDocument } from "../crypto/vault.ts";

const MAX_BYTES = 4_000_000;

/** Write the file. */
export function vaultFile(document: VaultDocument): Blob {
  return new Blob([JSON.stringify(document)], { type: "application/json" });
}

function isVault(value: unknown): value is VaultDocument {
  const { format, version, kdf, wraps, ciphertext } = (value ?? {}) as Partial<VaultDocument>;
  return (
    format === "skadi/vault" &&
    version === 1 &&
    Boolean(kdf) &&
    Array.isArray(wraps) &&
    typeof ciphertext === "string"
  );
}

/** Read a file, and refuse one of another account. */
export async function readVaultFile(file: Blob, userId: string): Promise<VaultDocument> {
  const value =
    file.size <= MAX_BYTES
      ? ((await file
          .text()
          .then(JSON.parse)
          .catch(() => null)) as unknown)
      : null;
  if (!isVault(value)) {
    throw new Error("Este ficheiro não é um cofre.");
  }
  if (value.user_id !== userId) {
    throw new Error("Este cofre é de outra conta.");
  }
  return value;
}
