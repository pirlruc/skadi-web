/** Give a vault from before protocol 1.1 its list of people, once (spec section 4). */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { fingerprint, takeTeamKey } from "../crypto/envelope.ts";
import { ownKeys, withContent, type Content, type OpenVault, type Person } from "./content.ts";

interface Membership {
  id: string;
  role: string;
}

type KeyView = Schemas["KeyView"];

/** Add the admins of a team that have a key, not compared. The first key seen for a person stays. */
function addAdmins(people: Record<string, Person>, key: KeyView): void {
  for (const admin of key.admins) {
    if (admin.has_key && admin.public_key && !(admin.user_id in people)) {
      people[admin.user_id] = { public_key: admin.public_key, compared: false };
    }
  }
}

/** The fingerprint of the team key that the own copy opens, or nothing when the copy fails the check. */
async function ownTeamPrint(open: OpenVault, teamId: string, key: KeyView): Promise<string | null> {
  if (!key.public_key || !key.own_wrap) {
    return null;
  }
  const found = { id: teamId, version: key.version, publicKey: key.public_key };
  const pair = await takeTeamKey(ownKeys(open), key.own_wrap, found, open.document.user_id).catch(
    () => null,
  );
  return pair ? fingerprint(teamId, pair.publicKey) : null;
}

/**
 * Read the key of every team where this account is an admin, and add the admins with a key as
 * not compared. A failed request throws, and nothing is written. Afterwards no key is trusted by first use.
 */
export async function addPeople(
  api: Api,
  open: OpenVault,
  teams: readonly Membership[],
): Promise<OpenVault> {
  if (open.content.people) {
    return open;
  }
  const own = { public_key: open.content.public_key, compared: true };
  const people: Record<string, Person> = { [open.document.user_id]: own };
  const trusted: Content["trusted"] = { ...open.content.trusted };
  for (const team of teams.filter((item) => item.role === "admin")) {
    const params = { path: { team_id: team.id } };
    const key = await ask(api.GET("/api/v1/teams/{team_id}/key", { params }));
    addAdmins(people, key);
    const print = trusted[team.id] === undefined ? await ownTeamPrint(open, team.id, key) : null;
    if (print) {
      trusted[team.id] = print;
    }
  }
  return withContent(open, { people, trusted });
}
