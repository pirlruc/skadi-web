import assert from "node:assert/strict";
import test from "node:test";

import type { Schemas } from "../api/client.ts";
import { fingerprint, takeTeamKey } from "../crypto/envelope.ts";
import { newKeyPair } from "../crypto/primitives.ts";
import { fakeApi } from "../test/fakeApi.ts";
import { ids } from "../test/data.ts";
import { teamKeyFor, vaultOf } from "../test/people.ts";
import { ownKeys } from "./content.ts";
import { chooseReceivers, createTeamKey, grantTeamKey, openTeamKey } from "./teamKey.ts";

type KeyView = Schemas["KeyView"];
const KEY = `/api/v1/teams/{team_id}/key`;
const WRAPS = `/api/v1/teams/{team_id}/key/{version}/wraps`;

const admin = (user_id: string, public_key: string | null, has_key = false) => ({
  user_id,
  alias: user_id === ids.ana ? "Ana" : "Rui",
  public_key,
  has_key,
});

test("a team key that is not the one of the listed public key is refused", async () => {
  const { open } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(open).publicKey });
  const other = await newKeyPair();
  await assert.rejects(
    openTeamKey(open, ids.team, { ...view, public_key: other.publicKey }),
    /não é a da tua cópia/,
  );
  assert.equal((await openTeamKey(open, ids.team, view)).publicKey, view.public_key);
});

test("a forged pair that is consistent still cannot be granted, because it changed", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const real = await teamKeyFor({ id: ids.ana, publicKey: own.publicKey });
  const forged = await teamKeyFor({ id: ids.ana, publicKey: own.publicKey });
  const open = {
    ...vault,
    content: {
      ...vault.content,
      trusted: { [ids.team]: await fingerprint(ids.team, real.pair.publicKey) },
      people: { ...vault.content.people, [ids.rui]: { public_key: "K", compared: true } },
    },
  };
  const rui = await newKeyPair();
  open.content.people[ids.rui] = { public_key: rui.publicKey, compared: true };
  const view: KeyView = {
    ...forged.view,
    admins: [admin(ids.ana, own.publicKey, true), admin(ids.rui, rui.publicKey)],
  };
  const { api, sent } = fakeApi({ [`POST ${WRAPS}`]: {} });
  await assert.rejects(
    grantTeamKey(api, open, ids.team, view, view.admins[1]!),
    /não é a que aceitaste/,
  );
  assert.deepEqual(sent(`POST ${WRAPS}`), []);
});

test("an admin whose listed key changed gets no copy", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const { view } = await teamKeyFor({ id: ids.ana, publicKey: own.publicKey });
  const known = await newKeyPair();
  const swapped = await newKeyPair();
  const open = {
    ...vault,
    content: {
      ...vault.content,
      people: {
        ...vault.content.people,
        [ids.rui]: { public_key: known.publicKey, compared: true },
      },
    },
  };
  const listed = admin(ids.rui, swapped.publicKey);
  const { api, sent } = fakeApi({ [`POST ${WRAPS}`]: {} });
  await assert.rejects(grantTeamKey(api, open, ids.team, view, listed), /ainda não foi confirmada/);
  assert.deepEqual(sent(`POST ${WRAPS}`), []);
  // The key that was compared gets its copy, sealed to the key of the vault.
  await grantTeamKey(api, open, ids.team, view, admin(ids.rui, known.publicKey));
  const [body] = sent(`POST ${WRAPS}`) as [Schemas["WrapBody"]];
  const taken = await takeTeamKey(
    known,
    body.sealed,
    { id: ids.team, version: view.version, publicKey: view.public_key! },
    ids.rui,
  );
  assert.equal(taken.publicKey, view.public_key);
});

test("a rotation seals only to the own key and to keys that were compared", async () => {
  const { open: vault } = await vaultOf();
  const own = ownKeys(vault);
  const compared = await newKeyPair();
  const uncompared = await newKeyPair();
  const open = {
    ...vault,
    content: {
      ...vault.content,
      people: {
        ...vault.content.people,
        [ids.rui]: { public_key: compared.publicKey, compared: true },
        [ids.other]: { public_key: uncompared.publicKey, compared: false },
      },
    },
  };
  const view: KeyView = {
    version: 3,
    public_key: null,
    usable: false,
    own_wrap: null,
    admins: [
      admin(ids.ana, own.publicKey),
      admin(ids.rui, compared.publicKey),
      admin(ids.other, uncompared.publicKey),
      admin("00000000-0000-4000-8000-0000000000f2", null),
    ],
  };
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  const made = await createTeamKey(api, open, ids.team, view);
  const [body] = sent(`POST ${KEY}`) as [Schemas["KeyBody"]];
  assert.deepEqual(body.wraps.map((wrap) => wrap.user_id).sort(), [ids.ana, ids.rui].sort());
  assert.deepEqual(
    made.skipped.map((item) => item.user_id),
    [ids.other],
  );
  assert.equal(made.fingerprint, await fingerprint(ids.team, body.public_key));
  assert.equal(body.version, 4);
});

test("a rotation is refused when the server lists another key for the own account", async () => {
  const { open } = await vaultOf();
  const view: KeyView = {
    version: 1,
    public_key: null,
    usable: false,
    own_wrap: null,
    admins: [admin(ids.ana, (await newKeyPair()).publicKey)],
  };
  const { api, sent } = fakeApi({ [`POST ${KEY}`]: {} });
  await assert.rejects(createTeamKey(api, open, ids.team, view), /não é a do teu cofre/);
  assert.deepEqual(sent(`POST ${KEY}`), []);
});

test("an admin of a vault without a list of people trusts nobody by first use", async () => {
  const { open: vault } = await vaultOf();
  const content = { ...vault.content };
  delete content.people;
  const open = { ...vault, content };
  const listed = admin(ids.rui, (await newKeyPair()).publicKey);
  const view: KeyView = {
    version: 0,
    public_key: null,
    usable: false,
    own_wrap: null,
    admins: [listed],
  };
  assert.deepEqual(chooseReceivers(open, view).skipped, [listed]);
});
