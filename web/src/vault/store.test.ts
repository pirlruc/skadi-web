import assert from "node:assert/strict";
import test from "node:test";
import { openDB } from "idb";

import { forgetVault, readVault, writeVault, type StoredVault } from "./store.ts";

const vault = (user: string): StoredVault => ({
  document: {
    format: "skadi/vault",
    version: 1,
    user_id: user,
    revision: 3,
    kdf: { name: "argon2id", memory_kib: 65_536, passes: 3, lanes: 1, salt: "AAAA" },
    wraps: [],
    iv: "AAAA",
    ciphertext: "AAAA",
  },
  synced: 3,
  backup: true,
});

test("a vault is written, read back, and forgotten", async () => {
  assert.equal(await readVault("store-a"), null);
  await writeVault(vault("store-a"));
  assert.deepEqual(await readVault("store-a"), vault("store-a"));
  await forgetVault("store-a");
  assert.equal(await readVault("store-a"), null);
});

test("a vault from before 1.1 loses its reminder date when it is read", async () => {
  const db = await openDB("skadi", 1);
  await db.put("vaults", { ...vault("store-b"), remindFrom: "2026-01-01" }, "store-b");
  db.close();
  assert.deepEqual(await readVault("store-b"), vault("store-b"));
  const again = await openDB("skadi", 1);
  assert.deepEqual(await again.get("vaults", "store-b"), vault("store-b"));
  again.close();
});
