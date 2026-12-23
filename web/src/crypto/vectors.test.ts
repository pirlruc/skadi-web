import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { continues, NO_HASH, readEntry } from "./audit.ts";
import {
  canonical,
  context,
  fromBase64,
  instant,
  text,
  toBase64,
  utf8,
  type Json,
} from "./bytes.ts";
import {
  fingerprint,
  giveTeamKey,
  newKeyPair,
  openEnvelope,
  sealEnvelope,
  takeTeamKey,
  type Envelope,
} from "./envelope.ts";
import { seal, unseal, type Sealed } from "./primitives.ts";
import {
  openContent,
  passkeyKey,
  passphraseWrap,
  profileChecksum,
  sealContent,
  unwrapKey,
  wrapKey,
  wrappingKey,
  type VaultDocument,
} from "./vault.ts";

interface Vectors {
  ids: Record<"athlete" | "admin" | "team" | "race" | "distance" | "envelope", string>;
  vault: Record<
    | "passphrase"
    | "salt"
    | "wrapping_key"
    | "vault_key"
    | "iv"
    | "wrapped_key"
    | "prf_output"
    | "passkey_wrapped_key"
    | "content"
    | "ciphertext",
    string
  > & { revision: number };
  team_key: Record<
    | "admin_private_key"
    | "admin_public_key"
    | "private_key"
    | "public_key"
    | "fingerprint"
    | "ephemeral_private_key"
    | "context",
    string
  > & { version: number; sealed: Sealed };
  envelope: Record<"expires_at" | "context" | "plaintext" | "ephemeral_private_key", string> & {
    sealed: Sealed;
  };
  profile: Record<"salt" | "canonical" | "checksum", string>;
  audit: Record<"previous" | "entry" | "hash" | "public_key" | "signature", string>;
}

const {
  ids,
  vault,
  team_key: team,
  envelope,
  profile,
  audit,
} = JSON.parse(
  readFileSync(new URL("../../contract/vectors-v1.json", import.meta.url), "utf8"),
) as Vectors;
const kdf = {
  name: "argon2id",
  memory_kib: 65_536,
  passes: 3,
  lanes: 1,
  salt: vault.salt,
} as const;
const address = {
  id: ids.envelope,
  team_id: ids.team,
  team_key_version: team.version,
  race_id: ids.race,
  distance_id: ids.distance,
  athlete_id: ids.athlete,
  fields: ["shirt_size", "full_name", "birth_date"] as Envelope["fields"],
  expires_at: envelope.expires_at,
};
const document: VaultDocument = {
  format: "skadi/vault",
  version: 1,
  user_id: ids.athlete,
  revision: vault.revision,
  kdf,
  wraps: [{ method: "passphrase", iv: vault.iv, ciphertext: vault.wrapped_key }],
  iv: vault.iv,
  ciphertext: vault.ciphertext,
};

test("the vault opens with the passphrase, also in another Unicode form", async () => {
  const key = await wrappingKey(vault.passphrase.normalize("NFKC"), kdf);
  assert.equal(toBase64(key), vault.wrapping_key);
  const vaultKey = await unwrapKey(ids.athlete, document.wraps[0]!, key);
  assert.equal(toBase64(vaultKey), vault.vault_key);
  assert.equal(canonical((await openContent(document, vaultKey)) as Json), vault.content);
});

test("the passkey unwraps the same key", async () => {
  const key = await passkeyKey(fromBase64(vault.prf_output));
  const wrap = { method: "passkey", iv: vault.iv, ciphertext: vault.passkey_wrapped_key } as const;
  assert.equal(toBase64(await unwrapKey(ids.athlete, wrap, key)), vault.vault_key);
});

test("a vault that this client writes can be read again", async () => {
  const vaultKey = fromBase64(vault.vault_key);
  const { kdf: own, wrap } = await passphraseWrap(
    ids.athlete,
    "cinco palavras bem fáceis",
    vaultKey,
  );
  const passkey = await wrapKey(
    ids.athlete,
    "passkey",
    fromBase64(vault.prf_output),
    vaultKey,
    "abc",
  );
  assert.equal(passkey.credential_id, "abc");
  const saved = await sealContent(
    { user_id: ids.athlete, revision: 1, kdf: own, wraps: [wrap, passkey] },
    vaultKey,
    { a: [1, null] },
  );
  const opened = await unwrapKey(
    ids.athlete,
    wrap,
    await wrappingKey("cinco palavras bem fáceis", own),
  );
  assert.deepEqual(await openContent(saved, opened), { a: [1, null] });
  await assert.rejects(openContent({ ...saved, revision: 2 }, opened));
  await assert.rejects(openContent({ ...saved, version: 2 as 1 }, opened), /unknown version/);
});

test("a server cannot weaken the passphrase, or make the device run out of memory", async () => {
  const changes = [
    { memory_kib: 65_535 },
    { memory_kib: 1_048_577 },
    { passes: 2 },
    { passes: 11 },
    { name: "pbkdf2" as "argon2id" },
  ];
  for (const change of changes) {
    await assert.rejects(wrappingKey("x", { ...kdf, ...change }), /not allowed/);
  }
});

test("the team key opens for its admin only", async () => {
  const admin = { publicKey: team.admin_public_key, privateKey: team.admin_private_key };
  const info = { id: ids.team, version: team.version, publicKey: team.public_key };
  const opened = await takeTeamKey(admin, team.sealed, info, ids.admin);
  assert.equal(opened.privateKey, team.private_key);
  await assert.rejects(takeTeamKey(admin, team.sealed, info, ids.athlete));
  const given = await giveTeamKey(
    team.private_key,
    { id: ids.admin, publicKey: admin.publicKey },
    ids.team,
    3,
  );
  const taken = await takeTeamKey(admin, given, { ...info, version: 3 }, ids.admin);
  assert.equal(taken.privateKey, team.private_key);
  assert.equal(await fingerprint(ids.team, team.public_key), team.fingerprint);
});

test("sealing gives the known bytes", async () => {
  const pair = {
    publicKey: envelope.sealed.ephemeral_key,
    privateKey: envelope.ephemeral_private_key,
  };
  const iv = fromBase64(envelope.sealed.iv);
  const sealed = await seal(team.public_key, utf8(envelope.plaintext), utf8(envelope.context), {
    pair,
    iv,
  });
  assert.deepEqual(sealed, envelope.sealed);
});

test("an envelope opens only as it was addressed", async () => {
  const teamKey = { publicKey: team.public_key, privateKey: team.private_key };
  const known: Envelope = { ...address, sealed: envelope.sealed };
  const expected = JSON.parse(envelope.plaintext) as { fields: Record<string, string> };
  assert.deepEqual(await openEnvelope(teamKey, known), expected.fields);
  const own = await sealEnvelope(team.public_key, address, { ...expected.fields, phone: "+351" });
  assert.deepEqual(await openEnvelope(teamKey, own), expected.fields);
  assert.equal(fromBase64(own.sealed.ciphertext).length, 1024 + 16);
  const changes: Partial<Envelope>[] = [
    { race_id: ids.distance },
    { team_id: ids.race },
    { athlete_id: ids.admin },
    { team_key_version: 3 },
    { expires_at: "2028-01-01T00:00:00Z" },
    { fields: ["full_name"] },
  ];
  for (const change of changes) {
    await assert.rejects(openEnvelope(teamKey, { ...own, ...change }));
  }
  await assert.rejects(openEnvelope(await newKeyPair(), own));
  await assert.rejects(
    unseal(teamKey, { ...own.sealed, version: 2 as 1 }, utf8("")),
    /unknown version/,
  );
});

test("the checksum needs the salt", async () => {
  const values = JSON.parse(profile.canonical) as Record<string, string>;
  assert.equal(await profileChecksum(profile.salt, values), profile.checksum);
});

test("the audit log is a signed chain", async () => {
  const line = { entry: audit.entry, hash: audit.hash, signature: audit.signature };
  const start = { sequence: readEntry(line).sequence - 1, hash: NO_HASH };
  assert.deepEqual(await continues(start, [line], audit.public_key), {
    sequence: start.sequence + 1,
    hash: audit.hash,
  });
  const edited = { ...line, entry: line.entry.replace("opened", "shared") };
  assert.equal(await continues(start, [edited], audit.public_key), null);
  assert.equal(await continues({ sequence: 5, hash: NO_HASH }, [line], audit.public_key), null);
  assert.equal(await continues(start, [{ ...line, hash: NO_HASH }], audit.public_key), null);
  assert.equal(
    await continues(
      start,
      [{ ...line, signature: toBase64(new Uint8Array(64)) }],
      audit.public_key,
    ),
    null,
  );
});

test("text helpers refuse what the protocol forbids", () => {
  assert.throws(() => context("a\nb"));
  assert.throws(() => text(new Uint8Array([0xff])));
  assert.equal(instant("2027-03-01T22:00:00.123+00:00"), "2027-03-01T22:00:00Z");
});
