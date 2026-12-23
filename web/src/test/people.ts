/** Vaults and team keys for tests. */

import { giveTeamKey, newKeyPair } from "../crypto/envelope.ts";
import type { KeyPair } from "../crypto/primitives.ts";
import type { Schemas } from "../api/client.ts";
import type { FieldName, Profile } from "../crypto/vault.ts";
import { createVault, withContent, type Content, type OpenVault } from "../vault/content.ts";
import { filled } from "../vault/fields.ts";
import { Reply, type Routes } from "./app.tsx";
import { ids, inDays } from "./data.ts";

export const PHRASE = "cinco palavras bem soltas";

export const PROFILE: Profile = {
  full_name: "Ana Exemplo da Silva",
  birth_date: "1990-02-28",
  gender: "F",
  nationality: "PT",
  id_document: "00000000 0 ZZ0",
  tax_number: "123456789",
  phone: "+351900000000",
  emergency_contact: "Rui 900000001",
  shirt_size: "S",
};

/** Create a vault with data, and what the server holds of it. */
export async function vaultOf(change: Partial<Content> = {}, userId: string = ids.ana) {
  const open = await withContent(await createVault(userId, PHRASE), {
    profile: PROFILE,
    ...change,
  });
  return { open, server: serverVault(open) };
}

/** Return the vault as the server shows it. */
export function serverVault(open: OpenVault, backup = true): Schemas["VaultView"] {
  return {
    revision: open.document.revision,
    public_key: open.content.public_key,
    checksum: "",
    filled_fields: filled(open.content.profile) as FieldName[],
    backup: backup ? open.document : null,
    updated_at: new Date().toISOString(),
  };
}

/** Create a team key with a copy for one admin. */
export async function teamKeyFor(
  admin: { id: string; publicKey: string },
  version = 1,
): Promise<{ pair: KeyPair; view: Schemas["KeyView"] }> {
  const pair = await newKeyPair();
  const own_wrap = await giveTeamKey(pair.privateKey, admin, ids.team, version);
  return {
    pair,
    view: {
      version,
      public_key: pair.publicKey,
      usable: true,
      own_wrap,
      admins: [{ user_id: admin.id, alias: "Ana", public_key: admin.publicKey, has_key: true }],
    },
  };
}

/** Keep the vault as the server does. */
export function vaultRoutes(
  first: Schemas["VaultView"] | null,
  box: { held: Schemas["VaultView"] | null } = { held: first },
): Routes {
  return {
    "GET /me/vault": () => box.held,
    "PUT /me/vault": ({ body }: { body: unknown }) => {
      const sent = body as Schemas["VaultBody"];
      if (sent.based_on !== (box.held?.revision ?? 0)) {
        return new Reply(409, "vault_changed", "O cofre mudou noutro dispositivo.");
      }
      box.held = { ...sent, backup: sent.backup ?? null, updated_at: inDays(0) };
      return box.held;
    },
  };
}
