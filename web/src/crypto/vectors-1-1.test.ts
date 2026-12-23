/**
 * Vectors of protocol 1.1 (section 7 of the protocol), built from its construction with the ids and the
 * scalars of the vectors of 1.0. The expected texts were computed with another implementation (Python,
 * hashlib), not with this code. Move them to `contract/vectors-v1.1.json` when the API release carries it.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { choose } from "../vault/state.ts";
import type { StoredVault } from "../vault/store.ts";
import { fromBase64, toBase64 } from "./bytes.ts";
import {
  checkAddress,
  KeyMismatch,
  sealEnvelope,
  takeTeamKey,
  userFingerprint,
  type Envelope,
} from "./envelope.ts";
import { holds, publicKeyOf, newKeyPair } from "./primitives.ts";
import type { VaultDocument } from "./vault.ts";

interface V1 {
  ids: Record<"athlete" | "admin" | "team" | "race" | "distance" | "envelope", string>;
  team_key: Record<
    "admin_public_key" | "admin_private_key" | "private_key" | "public_key",
    string
  > & {
    version: number;
    sealed: Parameters<typeof takeTeamKey>[1];
  };
  envelope: { expires_at: string };
}

const {
  ids,
  team_key: team,
  envelope,
} = JSON.parse(
  readFileSync(new URL("../../contract/vectors-v1.json", import.meta.url), "utf8"),
) as V1;

test("the fingerprint of a user key has the user id in the hash", async () => {
  assert.equal(await userFingerprint(ids.admin, team.admin_public_key), "M3SA PWRD G44K Z7FF");
  assert.equal(await userFingerprint(ids.athlete, team.admin_public_key), "MR3U 2REQ PBOM GTVI");
});

/** A PKCS #8 key of the same private scalar with another public key written in it. */
function withEmbedded(privateKey: string, publicKey: string): string {
  const bytes = fromBase64(privateKey);
  bytes.set(fromBase64(publicKey), bytes.length - 65);
  return toBase64(bytes);
}

test("a team key matches only the public key that its scalar makes", async () => {
  // The listed key.
  assert.equal(await publicKeyOf(team.private_key), team.public_key);
  assert.equal(await holds(team.private_key, team.public_key), true);
  // Another key of the same team.
  assert.equal(await holds(team.private_key, team.admin_public_key), false);
  // A file that lies about its own public key. The derived point is the truth.
  const lying = withEmbedded(team.private_key, team.admin_public_key);
  assert.equal(await publicKeyOf(lying), team.public_key);
  assert.equal(await holds(lying, team.admin_public_key), false);
  assert.equal(await holds(lying, team.public_key), true);
  // A listed key that is no point of the curve.
  assert.equal(await holds(team.private_key, toBase64(new Uint8Array(65).fill(4))), false);
  assert.equal(await holds(team.private_key, "not base64!"), false);
  assert.equal(await holds("AAAA", team.public_key), false);
});

test("opening a team key refuses a listed key that is not its own", async () => {
  const admin = {
    publicKey: team.admin_public_key,
    privateKey: team.admin_private_key,
  };
  const info = { id: ids.team, version: team.version, publicKey: team.public_key };
  assert.equal((await takeTeamKey(admin, team.sealed, info, ids.admin)).publicKey, team.public_key);
  await assert.rejects(
    takeTeamKey(admin, team.sealed, { ...info, publicKey: team.admin_public_key }, ids.admin),
    KeyMismatch,
  );
  const stranger = await newKeyPair();
  await assert.rejects(
    takeTeamKey(admin, team.sealed, { ...info, publicKey: stranger.publicKey }, ids.admin),
    KeyMismatch,
  );
});

const base = {
  id: ids.envelope,
  team_id: ids.team,
  team_key_version: team.version,
  race_id: ids.race,
  distance_id: ids.distance,
  athlete_id: ids.athlete,
  fields: ["full_name"] as Envelope["fields"],
  expires_at: envelope.expires_at,
};
const asked = {
  teamId: ids.team,
  teamKeyVersion: team.version,
  raceId: ids.race,
  athleteId: ids.athlete,
  distanceId: ids.distance,
  now: Date.parse(envelope.expires_at) - 60_000,
};

test("an envelope is checked against what was asked, before it is opened", async () => {
  const sealed = await sealEnvelope(team.public_key, base, { full_name: "Ana" });
  assert.equal(checkAddress(sealed, asked), true);
  const wrong: Partial<typeof asked>[] = [
    { teamId: ids.race },
    { teamKeyVersion: team.version + 1 },
    { raceId: ids.distance },
    { athleteId: ids.admin },
    { distanceId: ids.race },
    { now: Date.parse(envelope.expires_at) },
    { now: Date.parse(envelope.expires_at) + 1 },
  ];
  for (const change of wrong) {
    assert.equal(checkAddress(sealed, { ...asked, ...change }), false, JSON.stringify(change));
  }
});

const document = (revision: number): VaultDocument => ({
  format: "skadi/vault",
  version: 1,
  user_id: ids.athlete,
  revision,
  kdf: { name: "argon2id", memory_kib: 65_536, passes: 3, lanes: 1, salt: "AAAA" },
  wraps: [],
  iv: "AAAA",
  ciphertext: "AAAA",
});

test("a backup replaces the stored vault only when it is the revision of the server and newer", () => {
  // Tuples of (backup, server, stored, replaces).
  const tuples: [number, number, number, boolean][] = [
    [12, 12, 5, true],
    [9, 12, 5, false],
    [12, 12, 12, false],
    [12, 12, 15, false],
    [13, 12, 5, false],
  ];
  for (const [backup, server, stored, replaces] of tuples) {
    const copies = {
      stored: { document: document(stored), synced: stored, backup: true } as StoredVault,
      server: {
        revision: server,
        backup: document(backup),
        public_key: "",
        checksum: "",
        filled_fields: [],
        updated_at: "",
      },
    };
    const { vault, rollback } = choose(copies);
    assert.equal(vault?.document.revision === backup && backup !== stored, replaces, `${backup}`);
    assert.equal(rollback, backup !== server || backup < stored, `rollback ${backup},${server}`);
  }
});

interface Published {
  ids: { other: string; now: string };
  user_key: { user_id: string; public_key: string; fingerprint: string };
  key_match: { name: string; private_key: string; listed: string; accepted: boolean }[];
  envelope_checks: {
    name: string;
    envelope: Record<string, string | number>;
    seen: string[];
    refused: string;
  }[];
  rollback: { backup: number; server: number; stored: number; replaces: boolean }[];
}

// The vectors of skadi-api (protocol 1.1), copied from its branch until its release carries them.
const published = JSON.parse(
  readFileSync(new URL("../../contract/vectors-v1.1.json", import.meta.url), "utf8"),
) as Published;

test("the published vectors: fingerprint of a user key", async () => {
  const { user_id, public_key, fingerprint } = published.user_key;
  assert.equal(await userFingerprint(user_id, public_key), fingerprint);
});

test("the published vectors: a team key matches or not", async () => {
  for (const item of published.key_match) {
    assert.equal(await holds(item.private_key, item.listed), item.accepted, item.name);
  }
});

test("the published vectors: the address of an envelope", () => {
  const now = Date.parse(published.ids.now);
  for (const item of published.envelope_checks) {
    const e = item.envelope as unknown as Envelope;
    const result = checkAddress(e, { ...asked, now }) && !item.seen.includes(e.id);
    assert.equal(result, item.refused === "", item.name);
  }
});

test("the published vectors: a rollback", () => {
  for (const item of published.rollback) {
    const copies = {
      stored: {
        document: document(item.stored),
        synced: item.stored,
        backup: true,
      } as StoredVault,
      server: {
        revision: item.server,
        backup: document(item.backup),
        public_key: "",
        checksum: "",
        filled_fields: [],
        updated_at: "",
      },
    };
    const replaces =
      choose(copies).vault?.document.revision === item.backup && item.backup !== item.stored;
    assert.equal(replaces, item.replaces, JSON.stringify(item));
  }
});
