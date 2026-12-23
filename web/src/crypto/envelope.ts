/** Team keys and the envelopes that only a team can open. */

import type { components } from "../api/schema.d.ts";
import {
  canonical,
  concat,
  context,
  fromBase64,
  instant,
  prefix,
  text,
  toBase64,
  utf8,
  type Bytes,
} from "./bytes.ts";
import { newKeyPair, seal, sha256, unseal, type KeyPair, type Sealed } from "./primitives.ts";
import type { FieldName, Profile } from "./vault.ts";

export type Envelope = components["schemas"]["EnvelopeBody"];
type Address = Omit<Envelope, "sealed">;

const PADDING = 1024;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function teamKeyContext(teamId: string, version: number, adminId: string): Bytes {
  return context("skadi/team-key/1", teamId, version, adminId);
}

/** Seal the private team key to one admin. */
export function giveTeamKey(
  privateKey: string,
  admin: { id: string; publicKey: string },
  teamId: string,
  version: number,
): Promise<Sealed> {
  return seal(admin.publicKey, fromBase64(privateKey), teamKeyContext(teamId, version, admin.id));
}

/** Open the own copy of the private team key. */
export async function takeTeamKey(
  own: KeyPair,
  wrap: Sealed,
  team: { id: string; version: number; publicKey: string },
  adminId: string,
): Promise<KeyPair> {
  const opened = await unseal(own, wrap, teamKeyContext(team.id, team.version, adminId));
  return { publicKey: team.publicKey, privateKey: toBase64(opened) };
}

export { newKeyPair };

/** Return the text that athletes and admins compare. */
export async function fingerprint(teamId: string, publicKey: string): Promise<string> {
  const digest = await sha256(concat(prefix("skadi/team-public/1", teamId), fromBase64(publicKey)));
  let bits = "";
  for (const byte of digest.slice(0, 10)) {
    bits += byte.toString(2).padStart(8, "0");
  }
  const letters = (bits.match(/.{5}/g) ?? []).map((group) => BASE32[Number.parseInt(group, 2)]);
  return (letters.join("").match(/.{4}/g) ?? []).join(" ");
}

function envelopeContext(address: Address): Bytes {
  return context(
    "skadi/envelope/1",
    address.team_id,
    address.team_key_version,
    address.race_id,
    address.distance_id,
    address.athlete_id,
    address.id,
    [...address.fields].sort().join(","),
    instant(address.expires_at),
  );
}

/** Write the plaintext of an envelope. The spaces hide the length of the values. */
function padded(fields: Profile): Bytes {
  const body = utf8(canonical({ fields: { ...fields } }));
  const spaces = (PADDING - (body.length % PADDING)) % PADDING;
  return concat(body, utf8(" ".repeat(spaces)));
}

/** Encrypt some fields of a profile for one team, race, and time. */
export async function sealEnvelope(
  teamPublicKey: string,
  address: Omit<Address, "fields"> & { fields: FieldName[] },
  profile: Profile,
): Promise<Envelope> {
  const chosen: Profile = Object.fromEntries(
    address.fields.map((name) => [name, profile[name] ?? ""]),
  );
  const full = {
    ...address,
    fields: [...address.fields].sort(),
    expires_at: instant(address.expires_at),
  };
  return { ...full, sealed: await seal(teamPublicKey, padded(chosen), envelopeContext(full)) };
}

/** Open an envelope with the private team key. */
export async function openEnvelope(teamKey: KeyPair, envelope: Envelope): Promise<Profile> {
  const opened = await unseal(teamKey, envelope.sealed, envelopeContext(envelope));
  return (JSON.parse(text(opened)) as { fields: Profile }).fields;
}
