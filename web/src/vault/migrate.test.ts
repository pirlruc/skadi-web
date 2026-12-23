import assert from "node:assert/strict";
import test from "node:test";

import type { Schemas } from "../api/client.ts";
import { fingerprint } from "../crypto/envelope.ts";
import { newKeyPair } from "../crypto/primitives.ts";
import { fakeApi } from "../test/fakeApi.ts";
import { ids } from "../test/data.ts";
import { teamKeyFor, vaultOf } from "../test/people.ts";
import { ownKeys } from "./content.ts";
import { addPeople } from "./migrate.ts";

const KEY = "GET /api/v1/teams/{team_id}/key";

async function oldVault() {
  const { open } = await vaultOf();
  const content = { ...open.content };
  delete content.people;
  return { ...open, content };
}

test("a vault without people gets the admins that have a key, not compared, and the team print", async () => {
  const open = await oldVault();
  const { pair, view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(open).publicKey });
  const rui = await newKeyPair();
  const listed: Schemas["KeyView"] = {
    ...view,
    admins: [
      ...view.admins,
      { user_id: ids.rui, alias: "Rui", public_key: rui.publicKey, has_key: true },
      { user_id: ids.other, alias: "Eva", public_key: null, has_key: false },
    ],
  };
  const { api } = fakeApi({ [KEY]: listed });
  const next = await addPeople(api, open, [
    { id: ids.team, role: "admin" },
    { id: ids.other, role: "athlete" },
  ]);
  assert.deepEqual(next.content.people, {
    [ids.ana]: { public_key: ownKeys(open).publicKey, compared: true },
    [ids.rui]: { public_key: rui.publicKey, compared: false },
  });
  assert.equal(next.content.trusted[ids.team], await fingerprint(ids.team, pair.publicKey));
  assert.equal(next.document.revision, open.document.revision + 1);
});

test("a failed request writes nothing and a vault with people is left alone", async () => {
  const open = await oldVault();
  const { api } = fakeApi({ [KEY]: { status: 500, code: "down", title: "down" } });
  await assert.rejects(addPeople(api, open, [{ id: ids.team, role: "admin" }]));
  const fresh = (await vaultOf()).open;
  assert.equal(await addPeople(api, fresh, [{ id: ids.team, role: "admin" }]), fresh);
});

test("a team key whose copy fails the check is not recorded, and an earlier print stays", async () => {
  const open = await oldVault();
  const { view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(open).publicKey });
  const other = await newKeyPair();
  const bad = fakeApi({ [KEY]: { ...view, public_key: other.publicKey } });
  const migrated = await addPeople(bad.api, open, [{ id: ids.team, role: "admin" }]);
  assert.deepEqual(migrated.content.trusted, {});
  const kept = {
    ...open,
    content: { ...open.content, trusted: { [ids.team]: "AAAA BBBB CCCC DDDD" } },
  };
  const good = fakeApi({ [KEY]: view });
  const again = await addPeople(good.api, kept, [{ id: ids.team, role: "admin" }]);
  assert.equal(again.content.trusted[ids.team], "AAAA BBBB CCCC DDDD");
});
