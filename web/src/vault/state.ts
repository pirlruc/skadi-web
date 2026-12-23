/** Which copy of the vault counts: the one on this device or the one on the server. */

import type { Schemas } from "../api/client.ts";
import type { StoredVault } from "./store.ts";

type ServerVault = Schemas["VaultView"] | null;

/** What is known before anybody types a passphrase. */
export interface Copies {
  stored: StoredVault | null;
  server: ServerVault;
}

/** The copy that opens, and whether the server offered a backup that goes back in time. */
export interface Choice {
  vault: StoredVault | null;
  rollback: boolean;
}

/**
 * Choose the copy (protocol 7.6). A backup replaces the copy of this device only when its revision is
 * the one that the server reports and it is newer than the stored document.
 */
export function choose({ stored, server }: Copies): Choice {
  const backup = server?.backup;
  if (!server || !backup) {
    return { vault: stored, rollback: false };
  }
  const offered: StoredVault = { document: backup, synced: server.revision, backup: true };
  if (!stored) {
    return { vault: offered, rollback: false };
  }
  const consistent = backup.revision === server.revision;
  if (consistent && backup.revision > stored.document.revision) {
    return { vault: offered, rollback: false };
  }
  return { vault: stored, rollback: !consistent || backup.revision < stored.document.revision };
}

/** Choose the newest copy that this device can open. */
export function newest(copies: Copies): StoredVault | null {
  return choose(copies).vault;
}

/** Whether another device changed the vault and left no copy to read. */
export function isBehind({ stored, server }: Copies): boolean {
  return Boolean(stored && server && !server.backup && server.revision > stored.synced);
}
