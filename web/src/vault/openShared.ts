/** Open what athletes shared, on the device of an admin. */

import { ask, type Api, type Schemas } from "../api/client.ts";
import { openEnvelope } from "../crypto/envelope.ts";
import type { KeyPair } from "../crypto/primitives.ts";
import type { OpenRow } from "../enrollments.ts";
import type { OpenVault } from "./content.ts";
import { openTeamKey } from "./teamKey.ts";

type Enrollment = Schemas["EnrollmentView"];

/** What could be read, and whose data could not. */
export interface Opened {
  rows: OpenRow[];
  failed: string[];
}

async function openOne(
  key: KeyPair,
  envelope: Schemas["EnvelopeBody"] | undefined,
  row: Enrollment,
): Promise<Opened> {
  try {
    return envelope
      ? { rows: [{ row, profile: await openEnvelope(key, envelope) }], failed: [] }
      : { rows: [], failed: [row.alias] };
  } catch {
    // The envelope was changed, or it was sealed for another key. The page names the athlete.
    return { rows: [], failed: [row.alias] };
  }
}

/** Fetch the envelopes of some enrollments, and decrypt them. */
export async function openShared(
  api: Api,
  open: OpenVault,
  teamId: string,
  rows: readonly Enrollment[],
): Promise<Opened> {
  const params = { path: { team_id: teamId } };
  const key = await openTeamKey(
    open,
    teamId,
    await ask(api.GET("/api/v1/teams/{team_id}/key", { params })),
  );
  const body = { enrollment_ids: rows.map((row) => row.id) };
  const envelopes = await ask(api.POST("/api/v1/teams/{team_id}/envelopes/open", { params, body }));
  const opened = await Promise.all(
    rows.map((row) =>
      openOne(
        key,
        envelopes.find((item) => item.athlete_id === row.user_id),
        row,
      ),
    ),
  );
  return {
    rows: opened.flatMap((item) => item.rows),
    failed: opened.flatMap((item) => item.failed),
  };
}
