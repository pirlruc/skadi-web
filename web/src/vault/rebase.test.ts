import assert from "node:assert/strict";
import test from "node:test";

import { fakeApi } from "../test/fakeApi.ts";
import { serverVault, vaultOf } from "../test/people.ts";
import { withContent } from "./content.ts";
import { NO_COPY, rebase, WENT_BACK } from "./rebase.ts";

const VAULT = "GET /api/v1/me/vault";

test("the newest backup is opened with the same key, and the edit goes on top of it", async () => {
  const { open: held } = await vaultOf();
  const newer = await withContent(await withContent(held, { consent: "signup" }), {
    profile: { ...held.content.profile, shirt_size: "L" },
  });
  const { api } = fakeApi({ [VAULT]: serverVault(newer) });
  const base = await rebase(api, held);
  assert.equal(base.document.revision, newer.document.revision);
  assert.equal(base.content.profile.shirt_size, "L");
  assert.equal(base.content.consent, "signup");
});

test("there is nothing to rebase on without a backup, or with one that does not match", async () => {
  const { open: held } = await vaultOf();
  const newer = await withContent(held, {});
  await assert.rejects(rebase(fakeApi({ [VAULT]: serverVault(newer, false) }).api, held), {
    message: NO_COPY,
  });
  await assert.rejects(rebase(fakeApi({ [VAULT]: null }).api, held), { message: NO_COPY });
  const lying = { ...serverVault(newer), revision: newer.document.revision + 1 };
  await assert.rejects(rebase(fakeApi({ [VAULT]: lying }).api, held), { message: NO_COPY });
});

test("a server that is behind this device is not written over", async () => {
  const { open: first } = await vaultOf();
  const held = await withContent(await withContent(first, {}), {});
  await assert.rejects(rebase(fakeApi({ [VAULT]: serverVault(first) }).api, held), {
    message: WENT_BACK,
  });
});

test("a backup of another vault key does not open", async () => {
  const { open: held } = await vaultOf();
  const { open: other } = await vaultOf({}, held.document.user_id);
  const newer = await withContent(other, {});
  await assert.rejects(rebase(fakeApi({ [VAULT]: serverVault(newer) }).api, held), {
    message: NO_COPY,
  });
});
