/** Which user keys this vault trusts (protocol 1.1, section 7.3). */

import type { Schemas } from "../api/client.ts";
import { userFingerprint } from "../crypto/envelope.ts";
import { withContent, type Content, type OpenVault, type Person } from "./content.ts";

type AdminKey = Schemas["AdminKey"];

/**
 * What the vault knows about the key that the server lists for an admin.
 * `known` is the only state that allows a team key to be sealed to the key.
 */
export type AdminTrust = "self" | "known" | "first-use" | "new" | "changed" | "no-vault";

/** Compare a listed admin key with the keys of the vault. */
export function checkAdmin(content: Content, ownId: string, admin: AdminKey): AdminTrust {
  if (!admin.public_key) {
    return "no-vault";
  }
  if (admin.user_id === ownId) {
    return admin.public_key === content.public_key ? "self" : "changed";
  }
  if (!content.people) {
    // A vault from before 1.1, until it is migrated. Nothing is trusted by first use.
    return "first-use";
  }
  const person: Person | undefined = content.people[admin.user_id];
  if (!person) {
    return "new";
  }
  if (person.public_key !== admin.public_key) {
    return "changed";
  }
  return person.compared ? "known" : "new";
}

/** The fingerprint that two admins compare for a listed key. */
export function printOfAdmin(admin: AdminKey): Promise<string> {
  return userFingerprint(admin.user_id, admin.public_key ?? "");
}

/** Record that the person compared the fingerprint of this key. It replaces a key that changed. */
export function trustAdmin(open: OpenVault, admin: AdminKey): Promise<OpenVault> {
  if (!admin.public_key) {
    throw new Error("Esta pessoa ainda não tem cofre.");
  }
  const people = {
    ...open.content.people,
    [admin.user_id]: { public_key: admin.public_key, compared: true },
  };
  return withContent(open, { people });
}
