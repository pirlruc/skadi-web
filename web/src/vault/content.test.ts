import assert from "node:assert/strict";
import { before, test } from "node:test";

import { NO_HASH, type AuditLine } from "../crypto/audit.ts";
import { random } from "../crypto/bytes.ts";
import { openContent, profileChecksum } from "../crypto/vault.ts";
import {
  after,
  checksum,
  createVault,
  openWithPasskey,
  openWithPassphrase,
  windowed,
  withContent,
  withPasskey,
  withPassphrase,
  type AuditCopy,
  type OpenVault,
} from "./content.ts";

const USER = "user-1";
const PHRASE = "cinco palavras bem soltas";

// Each passphrase derivation is slow on purpose, so the tests share one vault.
let fresh: OpenVault;
before(async () => {
  fresh = await createVault(USER, PHRASE);
});

const methods = (open: OpenVault) => open.document.wraps.map((wrap) => wrap.method);

test("a new vault asks before sharing, and trusts only its own key", () => {
  const { content, document } = fresh;
  assert.equal(content.consent, "ask");
  assert.deepEqual(content.people, {
    [USER]: { public_key: content.public_key, compared: true },
  });
  assert.deepEqual(content.profile, {});
  assert.deepEqual(content.trusted, {});
  assert.deepEqual(content.audit, { public_key: "", sequence: 0, hash: NO_HASH, lines: [] });
  assert.equal(document.revision, 1);
  assert.deepEqual(methods(fresh), ["passphrase"]);
});

test("a way to unlock that the vault does not have is refused", async () => {
  await assert.rejects(openWithPasskey(fresh.document, random(32)), {
    message: "no such way to unlock",
  });
});

test("a new passkey replaces the old one, and leaves the passphrase", async () => {
  const one = await withPasskey(fresh, "credential-a", random(32));
  const prf = random(32);
  const two = await withPasskey(one, "credential-b", prf);
  assert.deepEqual(methods(two), ["passphrase", "passkey"]);
  assert.deepEqual(two.document.wraps[0], fresh.document.wraps[0]);
  assert.equal(two.document.wraps[1]?.credential_id, "credential-b");
  assert.equal(two.document.revision, fresh.document.revision + 2);
  assert.deepEqual((await openWithPasskey(two.document, prf)).content, fresh.content);
});

test("a new passphrase goes first, and the passkey stays", async () => {
  const held = await withPasskey(fresh, "credential-a", random(32));
  const changed = await withPassphrase(held, "outras palavras bem soltas");
  assert.deepEqual(methods(changed), ["passphrase", "passkey"]);
  assert.deepEqual(changed.document.wraps[1], held.document.wraps[1]);
  assert.notDeepEqual(changed.document.wraps[0], held.document.wraps[0]);
  const opened = await openWithPassphrase(changed.document, "outras palavras bem soltas");
  assert.deepEqual(opened.content, fresh.content);
});

test("the access log keeps the last 200 lines and the head of the chain", () => {
  const copy = (length: number): AuditCopy => ({
    public_key: "key",
    sequence: length,
    hash: "head",
    lines: Array.from({ length }, (_, index): AuditLine => ({
      entry: String(index),
      hash: "",
      signature: "",
    })),
  });
  for (const length of [0, 199, 200]) {
    const short = copy(length);
    assert.equal(windowed(short), short);
    assert.equal(short.lines.length, length);
  }
  for (const length of [201, 450]) {
    const long = copy(length);
    assert.deepEqual(windowed(long), { ...long, lines: long.lines.slice(length - 200) });
  }
});

test("the checksum follows the profile and nothing else", async () => {
  const first = await checksum(fresh);
  assert.equal(first, await profileChecksum(fresh.content.salt, {}));
  const consented = await withContent(fresh, { consent: "signup" });
  assert.equal(await checksum(consented), first);
  const changed = await withContent(fresh, { profile: { shirt_size: "L" } });
  assert.notEqual(await checksum(changed), first);
});

test("a local vault is numbered after the server, and never goes back", async () => {
  const ahead = await after(fresh, 7);
  assert.equal(ahead.document.revision, 8);
  assert.deepEqual(await openContent(ahead.document, ahead.key), fresh.content);
  const behind = await after(ahead, 2);
  assert.equal(behind.document.revision, 9);
});
