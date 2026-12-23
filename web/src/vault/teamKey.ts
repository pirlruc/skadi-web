/** Create, share, and use the key of a team on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { giveTeamKey, newKeyPair, takeTeamKey } from "../crypto/envelope.ts";
import type { KeyPair } from "../crypto/primitives.ts";
import { ownKeys, type OpenVault } from "./content.ts";

type KeyView = Schemas["KeyView"];
type AdminKey = Schemas["AdminKey"];

/** Open the own copy of the team key. */
export async function openTeamKey(open: OpenVault, teamId: string, key: KeyView): Promise<KeyPair> {
  if (!key.public_key || !key.own_wrap) {
    throw new Error(
      "Não tens a chave da equipa. Pede a outro administrador que te dê acesso, na página da equipa.",
    );
  }
  const team = { id: teamId, version: key.version, publicKey: key.public_key };
  return takeTeamKey(ownKeys(open), key.own_wrap, team, open.document.user_id).catch(() => {
    throw new Error(
      "A tua cópia da chave não abre com este cofre. Pede a outro administrador que te dê acesso outra vez.",
    );
  });
}

async function wrapFor(
  privateKey: string,
  admin: AdminKey,
  teamId: string,
  version: number,
): Promise<Schemas["WrapBody"][]> {
  if (!admin.public_key) {
    return [];
  }
  const receiver = { id: admin.user_id, publicKey: admin.public_key };
  return [
    { user_id: admin.user_id, sealed: await giveTeamKey(privateKey, receiver, teamId, version) },
  ];
}

/** Create the next version, with a copy for every admin who has a vault. */
export async function createTeamKey(api: Api, teamId: string, key: KeyView): Promise<void> {
  const pair = await newKeyPair();
  const version = key.version + 1;
  const wraps = (
    await Promise.all(key.admins.map((admin) => wrapFor(pair.privateKey, admin, teamId, version)))
  ).flat();
  const body = { version, public_key: pair.publicKey, wraps };
  await ask(
    api.POST("/api/v1/teams/{team_id}/key", { params: { path: { team_id: teamId } }, body }),
  );
}

/** Seal the current key to another admin. */
export async function grantTeamKey(
  api: Api,
  open: OpenVault,
  teamId: string,
  key: KeyView,
  admin: AdminKey,
): Promise<void> {
  const { privateKey } = await openTeamKey(open, teamId, key);
  const [body] = await wrapFor(privateKey, admin, teamId, key.version);
  if (!body) {
    throw new Error("Esta pessoa ainda não tem um cofre.");
  }
  await ask(
    api.POST("/api/v1/teams/{team_id}/key/{version}/wraps", {
      params: { path: { team_id: teamId, version: key.version } },
      body,
    }),
  );
}
