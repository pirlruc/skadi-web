/** Read the access log, and compare it with the copy in the vault. */

import { ask, type Api } from "../api/client.ts";
import { continues } from "../crypto/audit.ts";
import { windowed, type AuditCopy } from "./content.ts";

/** The log after a read. With `broken`, the server no longer tells the same story. */
export interface LogState {
  copy: AuditCopy;
  fresh: number;
  broken: boolean;
}

/** Read the entries after the copy, and check the hashes and signatures. */
export async function readLog(api: Api, copy: AuditCopy): Promise<LogState> {
  let state = copy;
  for (;;) {
    const page = await ask(
      api.GET("/api/v1/me/audit", { params: { query: { after: state.sequence } } }),
    );
    const sameKey = copy.public_key === "" || copy.public_key === page.public_key;
    const head = sameKey ? await continues(state, page.items, page.public_key) : null;
    if (!head) {
      return { copy: state, fresh: state.sequence - copy.sequence, broken: true };
    }
    state = windowed({
      ...head,
      public_key: page.public_key,
      lines: [...state.lines, ...page.items],
    });
    if (!page.more) {
      return { copy: state, fresh: state.sequence - copy.sequence, broken: false };
    }
  }
}
