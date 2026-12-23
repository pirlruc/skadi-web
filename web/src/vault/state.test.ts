import assert from "node:assert/strict";
import test from "node:test";
import * as fc from "fast-check";

import type { Schemas } from "../api/client.ts";
import { choose, isBehind, newest } from "./state.ts";
import type { StoredVault } from "./store.ts";

const document = (revision: number): Schemas["VaultBackup"] => ({
  format: "skadi/vault",
  version: 1,
  user_id: "00000000-0000-4000-8000-000000000000",
  revision,
  kdf: { name: "argon2id", memory_kib: 65_536, passes: 3, lanes: 1, salt: "AAAA" },
  wraps: [],
  iv: "AAAA",
  ciphertext: "AAAA",
});

const stored = (revision: number, synced: number): StoredVault => ({
  document: document(revision),
  synced,
  backup: true,
});

const server = (revision: number, backup: number | null): Schemas["VaultView"] => ({
  revision,
  backup: backup === null ? null : document(backup),
  public_key: "",
  checksum: "",
  filled_fields: [],
  updated_at: "2026-01-01T00:00:00Z",
});

const revision = fc.nat(40);

const replaced = (vault: StoredVault | null, offered: number, mine: number): boolean =>
  vault?.document.revision === offered && offered !== mine;

function check(have: [number, number] | null, at: number, offered: number | null): void {
  const copies = {
    stored: have ? stored(have[0], have[1]) : null,
    server: server(at, offered),
  };
  const { vault, rollback } = choose(copies);
  assert.equal(newest(copies), vault);
  if (have) {
    checkKept(vault, have[0]);
    checkReplaced(vault, offered, at, have[0]);
  }
  if (offered === null || rollback) {
    assert.deepEqual(vault, copies.stored);
  }
  assert.ok(offered !== null || !rollback, "no backup, no rollback");
}

function checkKept(vault: StoredVault | null, mine: number): void {
  assert.ok(vault && vault.document.revision >= mine);
}

function checkReplaced(
  vault: StoredVault | null,
  offered: number | null,
  at: number,
  mine: number,
): void {
  if (offered !== null && replaced(vault, offered, mine)) {
    assert.equal(offered, at, "a backup that replaces is the revision of the server");
    assert.ok(offered > mine);
  }
}

test("a stored vault is never replaced by an older one, and a backup counts only at the server revision", () => {
  fc.assert(
    fc.property(
      fc.option(fc.tuple(revision, revision), { nil: null }),
      revision,
      fc.option(revision, { nil: null }),
      check,
    ),
  );
});

test("a vault is behind only when the server went on and kept no backup", () => {
  fc.assert(
    fc.property(revision, revision, revision, (mine, synced, at) => {
      assert.equal(
        isBehind({ stored: stored(mine, synced), server: server(at, null) }),
        at > synced,
      );
      assert.equal(isBehind({ stored: stored(mine, synced), server: server(at, at) }), false);
    }),
  );
});
