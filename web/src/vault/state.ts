/** Which copy of the vault counts: the one on this device or the one on the server. */

import type { Schemas } from "../api/client.ts";
import type { StoredVault } from "./store.ts";

type ServerVault = Schemas["VaultView"] | null;

/** What is known before anybody types a passphrase. */
export interface Copies {
  stored: StoredVault | null;
  server: ServerVault;
}

/** Choose the newest copy that this device can open. */
export function newest({ stored, server }: Copies): StoredVault | null {
  if (server?.backup && (!stored || server.revision > stored.synced)) {
    return {
      document: server.backup,
      synced: server.revision,
      backup: true,
      remindFrom: stored?.remindFrom ?? null,
    };
  }
  return stored;
}

/** Whether another device changed the vault and left no copy to read. */
export function isBehind({ stored, server }: Copies): boolean {
  return Boolean(stored && server && !server.backup && server.revision > stored.synced);
}
