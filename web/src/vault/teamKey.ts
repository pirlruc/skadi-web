/** Create, share, and use the key of a team on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import {
  fingerprint,
  giveTeamKey,
  KeyMismatch,
  newKeyPair,
  takeTeamKey,
} from "../crypto/envelope.ts";
import type { KeyPair } from "../crypto/primitives.ts";
import { ownKeys, withContent, type OpenVault } from "./content.ts";
import { checkAdmin } from "./trust.ts";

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
  return takeTeamKey(ownKeys(open), key.own_wrap, team, open.document.user_id).catch(
    (error: unknown) => {
      throw new Error(
        error instanceof KeyMismatch
          ? "A chave que o servidor mostra para a equipa não é a da tua cópia. Não a uses, e avisa os outros administradores."
          : "A tua cópia da chave não abre com este cofre. Pede a outro administrador que te dê acesso outra vez.",
      );
    },
  );
}

/** What this vault remembers about the key of a team, compared with the key that a wrap opened. */
export type TeamKeyTrust = "new" | "known" | "changed";

/** Compare the fingerprint of the opened key with the one that this admin accepted. */
export async function checkTeamKey(
  open: OpenVault,
  teamId: string,
  publicKey: string,
): Promise<{ trust: TeamKeyTrust; fingerprint: string }> {
  const print = await fingerprint(teamId, publicKey);
  const known = open.content.trusted[teamId];
  const trust = known === undefined ? "new" : known === print ? "known" : "changed";
  return { trust, fingerprint: print };
}

/** An edit of the vault that records the accepted fingerprint of a team key. */
export function rememberTeamKey(teamId: string, print: string) {
  return (open: OpenVault) =>
    withContent(open, { trusted: { ...open.content.trusted, [teamId]: print } });
}

/** Open the current key and refuse to go on with a key that is not the one that was accepted. */
async function openKnownTeamKey(open: OpenVault, teamId: string, key: KeyView): Promise<KeyPair> {
  const pair = await openTeamKey(open, teamId, key);
  if ((await checkTeamKey(open, teamId, pair.publicKey)).trust === "changed") {
    throw new Error(
      "A chave da equipa não é a que aceitaste. Confirma a impressão com outro administrador, na página da equipa, antes de continuares.",
    );
  }
  return pair;
}

/** The admins that get a copy, and those that do not because nobody compared their key. */
export interface Receivers {
  receivers: { id: string; publicKey: string }[];
  skipped: AdminKey[];
}

/** Choose who gets a copy. The own copy goes to the own key of the vault, others only after a comparison. */
export function chooseReceivers(open: OpenVault, key: KeyView): Receivers {
  const ownId = open.document.user_id;
  const receivers = [{ id: ownId, publicKey: open.content.public_key }];
  const skipped: AdminKey[] = [];
  for (const admin of key.admins) {
    const state = checkAdmin(open.content, ownId, admin);
    if (state === "self") {
      continue;
    }
    if (state === "changed" && admin.user_id === ownId) {
      throw new Error(
        "O servidor mostra para ti uma chave que não é a do teu cofre. Não é seguro criar uma chave da equipa.",
      );
    }
    if (state === "known" && admin.public_key) {
      receivers.push({ id: admin.user_id, publicKey: admin.public_key });
    } else if (state !== "no-vault") {
      skipped.push(admin);
    }
  }
  return { receivers, skipped };
}

/** What a new key leaves behind: the text to compare, and who did not get a copy. */
export interface Created {
  fingerprint: string;
  skipped: AdminKey[];
}

/** Create the next version, with a copy for the own key and for every admin whose key was compared. */
export async function createTeamKey(
  api: Api,
  open: OpenVault,
  teamId: string,
  key: KeyView,
): Promise<Created> {
  const { receivers, skipped } = chooseReceivers(open, key);
  const pair = await newKeyPair();
  const version = key.version + 1;
  const wraps = await Promise.all(
    receivers.map(async (receiver) => ({
      user_id: receiver.id,
      sealed: await giveTeamKey(pair.privateKey, receiver, teamId, version),
    })),
  );
  const body = { version, public_key: pair.publicKey, wraps };
  await ask(
    api.POST("/api/v1/teams/{team_id}/key", { params: { path: { team_id: teamId } }, body }),
  );
  return { fingerprint: await fingerprint(teamId, pair.publicKey), skipped };
}

/** Seal the current key to another admin whose key this vault trusts. */
export async function grantTeamKey(
  api: Api,
  open: OpenVault,
  teamId: string,
  key: KeyView,
  admin: AdminKey,
): Promise<void> {
  if (checkAdmin(open.content, open.document.user_id, admin) !== "known" || !admin.public_key) {
    throw new Error(
      "A chave desta pessoa ainda não foi confirmada. Compara a impressão com ela, e só depois dá acesso.",
    );
  }
  const { privateKey } = await openKnownTeamKey(open, teamId, key);
  const receiver = { id: admin.user_id, publicKey: admin.public_key };
  const sealed = await giveTeamKey(privateKey, receiver, teamId, key.version);
  await ask(
    api.POST("/api/v1/teams/{team_id}/key/{version}/wraps", {
      params: { path: { team_id: teamId, version: key.version } },
      body: { user_id: admin.user_id, sealed },
    }),
  );
}
