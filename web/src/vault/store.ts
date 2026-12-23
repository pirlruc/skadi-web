/** The encrypted vaults of this browser, in IndexedDB. */

import { openDB, type DBSchema } from "idb";

import type { VaultDocument } from "../crypto/vault.ts";

/** One vault on this device. Nothing in it can be read without the passphrase. */
export interface StoredVault {
  document: VaultDocument;
  /** Revision that the server had after the last sync. */
  synced: number;
  /** Whether the server keeps an encrypted copy. */
  backup: boolean;
}

interface Schema extends DBSchema {
  vaults: { key: string; value: StoredVault };
}

function database() {
  return openDB<Schema>("skadi", 1, {
    upgrade(db) {
      db.createObjectStore("vaults");
    },
  });
}

async function withDatabase<T>(
  work: (db: Awaited<ReturnType<typeof database>>) => Promise<T>,
): Promise<T> {
  const db = await database();
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

/** Read the vault of an account. */
export async function readVault(userId: string): Promise<StoredVault | null> {
  return withDatabase(async (db) => {
    const found = await db.get("vaults", userId);
    if (found && "remindFrom" in found) {
      // Before 1.1 a plain date was kept here. It lives in the vault now.
      const { document, synced, backup } = found;
      const clean = { document, synced, backup };
      await db.put("vaults", clean, userId);
      return clean;
    }
    return found ?? null;
  });
}

/** Write the vault of an account, and ask the browser to keep it. */
export async function writeVault(vault: StoredVault): Promise<void> {
  await withDatabase((db) => db.put("vaults", vault, vault.document.user_id));
  await navigator.storage?.persist?.();
}

/** Delete the vault of an account from this browser. */
export function forgetVault(userId: string): Promise<void> {
  return withDatabase((db) => db.delete("vaults", userId));
}
