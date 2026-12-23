/** Share some fields for one race: check the team key, seal, and send. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { fingerprint, sealEnvelope } from "../crypto/envelope.ts";
import type { FieldName } from "../crypto/vault.ts";
import type { OpenVault } from "./content.ts";

const HOUR = 3_600_000;
const ANSWER_HOURS = 72;
const LONGEST = 30 * 24 * HOUR;
// The clock of a phone can be a little ahead of the server.
const MARGIN = 5 * 60_000;

/** Return the end of a share on sign-up: the deadline plus 72 hours, at most 30 days. */
export function signupExpiry(deadline: string | null, now = Date.now()): Date {
  const planned = deadline ? Date.parse(deadline) + ANSWER_HOURS * HOUR : 0;
  return new Date(Math.min(Math.max(now + ANSWER_HOURS * HOUR, planned), now + LONGEST) - MARGIN);
}

/** Return the end of a single answer. */
export function answerExpiry(hours: number, now = Date.now()): Date {
  return new Date(now + hours * HOUR - MARGIN);
}

/** A team key with the state of the athlete's trust in it. */
export interface TeamTrust {
  version: number;
  publicKey: string;
  fingerprint: string;
  /** `changed` needs an answer of the athlete before anything is shared. */
  trust: "new" | "known" | "changed";
}

/** Compare the key of a team with the one the athlete accepted. */
export async function checkTeam(
  open: OpenVault,
  teamId: string,
  key: Schemas["KeyView"],
): Promise<TeamTrust | null> {
  if (!key.usable || !key.public_key) {
    return null;
  }
  const print = await fingerprint(teamId, key.public_key);
  const known = open.content.trusted[teamId];
  const trust = known === undefined ? "new" : known === print ? "known" : "changed";
  return { version: key.version, publicKey: key.public_key, fingerprint: print, trust };
}

/** What an envelope is for. */
export interface Target {
  teamId: string;
  raceId: string;
  /** Empty while the race has no distances. */
  distanceId: string | null;
  fields: FieldName[];
  expires: Date;
}

/** Seal the fields and send the envelope. */
export async function share(
  api: Api,
  open: OpenVault,
  team: TeamTrust,
  target: Target,
): Promise<void> {
  const envelope = await sealEnvelope(
    team.publicKey,
    {
      id: crypto.randomUUID(),
      team_id: target.teamId,
      team_key_version: team.version,
      race_id: target.raceId,
      distance_id: target.distanceId ?? target.raceId,
      athlete_id: open.document.user_id,
      fields: target.fields,
      expires_at: target.expires.toISOString(),
    },
    open.content.profile,
  );
  await ask(api.POST("/api/v1/me/envelopes", { body: envelope }));
}
