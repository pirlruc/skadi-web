/** Put an edit on top of the newest version of the vault, when another device saved first. */

import { ask, type Api } from "../api/client.ts";
import { openContent } from "../crypto/vault.ts";
import type { Content, OpenVault } from "./content.ts";

/** The server is ahead of this device and keeps no copy to read, so the edit cannot be rebased. */
export const NO_COPY =
  "O cofre mudou noutro dispositivo e o servidor não guarda uma cópia. Abre o cofre outra vez, a partir do ficheiro ou do outro dispositivo.";

/** The server is behind this device, which a normal save never causes. */
export const WENT_BACK =
  "O servidor tem uma versão do cofre mais antiga do que a deste dispositivo. Não vou guardar por cima.";

/**
 * Read the newest backup, open it with the same vault key, and return it as the base for an edit.
 * It refuses when there is no backup, when the backup is not the revision that the server reports, and
 * when it is older than the version held here.
 */
export async function rebase(api: Api, held: OpenVault): Promise<OpenVault> {
  const server = await ask(api.GET("/api/v1/me/vault"));
  const backup = server?.backup;
  if (!server || !backup || backup.revision !== server.revision) {
    throw new Error(NO_COPY);
  }
  if (server.revision < held.document.revision) {
    throw new Error(WENT_BACK);
  }
  const content = (await openContent(backup, held.key).catch(() => {
    throw new Error(NO_COPY);
  })) as Content;
  return { document: backup, key: held.key, content };
}
