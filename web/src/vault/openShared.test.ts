import assert from "node:assert/strict";
import test from "node:test";

import type { Schemas } from "../api/client.ts";
import { sealEnvelope } from "../crypto/envelope.ts";
import { fakeApi } from "../test/fakeApi.ts";
import { enrollment, ids, inDays } from "../test/data.ts";
import { PROFILE, teamKeyFor, vaultOf } from "../test/people.ts";
import { ownKeys } from "./content.ts";
import { openShared } from "./openShared.ts";

type Envelope = Schemas["EnvelopeBody"];
type Address = Parameters<typeof sealEnvelope>[1];

async function setup() {
  const { open } = await vaultOf();
  const { pair, view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(open).publicKey });
  const address: Address = {
    id: ids.enrollment,
    team_id: ids.team,
    team_key_version: view.version,
    race_id: ids.race,
    distance_id: ids.short,
    athlete_id: ids.ana,
    fields: ["full_name" as const],
    expires_at: inDays(2),
  };
  const good = await sealEnvelope(pair.publicKey, address, PROFILE);
  const run = async (envelopes: Envelope[], now = Date.now()) => {
    const { api, sent } = fakeApi({
      "GET /api/v1/teams/{team_id}/key": view,
      "POST /api/v1/teams/{team_id}/envelopes/open": envelopes,
    });
    const opened = await openShared(api, open, ids.team, ids.race, [enrollment], now);
    return { opened, sent };
  };
  return { address, good, run, pair };
}

test("an envelope for the right race, key version, and athlete opens", async () => {
  const { good, run } = await setup();
  const { opened } = await run([good]);
  assert.deepEqual(opened.failed, []);
  assert.deepEqual(opened.rows[0]?.profile, { full_name: PROFILE.full_name });
});

test("an envelope for another race, key version, athlete, or distance is never decrypted", async () => {
  const { address, good, run, pair } = await setup();
  const make = (change: Partial<typeof address>) =>
    sealEnvelope(pair.publicKey, { ...address, ...change }, PROFILE);
  const wrong = [
    await make({ race_id: ids.other }),
    await make({ team_key_version: 9 }),
    await make({ athlete_id: ids.rui }),
    await make({ distance_id: ids.long }),
    await make({ team_id: ids.other }),
    await make({ expires_at: inDays(-1) }),
  ];
  for (const envelope of wrong) {
    const { opened } = await run([envelope]);
    assert.deepEqual(opened.rows, [], JSON.stringify(envelope.race_id));
    assert.deepEqual(opened.failed, ["Ana"]);
  }
  // An envelope that ended on the device clock.
  const late = await run([good], Date.now() + 3 * 86_400_000);
  assert.deepEqual(late.opened.failed, ["Ana"]);
});

test("two envelopes of one athlete, or one id twice, open nothing", async () => {
  const { address, good, run, pair } = await setup();
  const second = await sealEnvelope(pair.publicKey, { ...address, id: ids.other }, PROFILE);
  assert.deepEqual((await run([good, second])).opened.failed, ["Ana"]);
  assert.deepEqual((await run([good, good])).opened.failed, ["Ana"]);
});

test("an enrollment without a distance is matched against the race", async () => {
  const { open } = await vaultOf();
  const { pair, view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(open).publicKey });
  const address = {
    id: ids.enrollment,
    team_id: ids.team,
    team_key_version: view.version,
    race_id: ids.race,
    distance_id: ids.race,
    athlete_id: ids.ana,
    fields: ["full_name" as const],
    expires_at: inDays(2),
  };
  const whole = await sealEnvelope(pair.publicKey, address, PROFILE);
  const { api } = fakeApi({
    "GET /api/v1/teams/{team_id}/key": view,
    "POST /api/v1/teams/{team_id}/envelopes/open": [whole],
  });
  const rows = [{ ...enrollment, distance_id: null }];
  const { opened } = { opened: await openShared(api, open, ids.team, ids.race, rows) };
  assert.deepEqual(opened.failed, []);
  assert.equal(opened.rows.length, 1);
});

test("an envelope that was changed after it was sealed is named, not shown", async () => {
  const { good, run } = await setup();
  const text = good.sealed.ciphertext;
  const broken = {
    ...good,
    sealed: { ...good.sealed, ciphertext: `${text[0] === "A" ? "B" : "A"}${text.slice(1)}` },
  };
  const { opened } = await run([broken]);
  assert.deepEqual(opened.rows, []);
  assert.deepEqual(opened.failed, ["Ana"]);
});
