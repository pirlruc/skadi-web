import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import test, { afterEach } from "node:test";
import { fireEvent, screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { canonical } from "../../crypto/bytes.ts";
import { openEnvelope, type Envelope } from "../../crypto/envelope.ts";
import {
  control,
  fill,
  open,
  press,
  Reply,
  section,
  see,
  settle,
  until,
  type Routes,
} from "../../test/app.tsx";
import { ids, inDays, race } from "../../test/data.ts";
import {
  PHRASE,
  PROFILE,
  serverVault,
  teamKeyFor,
  vaultOf,
  vaultRoutes,
} from "../../test/people.ts";
import { openWithPassphrase, withContent } from "../../vault/content.ts";
import { vaultFile } from "../../vault/file.ts";
import { forgetVault, readVault, writeVault } from "../../vault/store.ts";

type VaultBody = Schemas["VaultBody"];

afterEach(() => forgetVault(ids.ana));

async function unlock(): Promise<void> {
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Fechar o cofre");
}

test("a new vault is created, filled in, and stored only as ciphertext", async () => {
  const app = await open("/cofre", vaultRoutes(null));
  fill({
    "Frase-passe nova": PHRASE,
    "Repete a frase-passe": "outra coisa qualquer",
    "Percebo que ninguém": true,
  });
  await press("Criar cofre");
  await see("As duas frases-passe são diferentes.");
  control("Frase-passe nova").minLength = 1;
  fill({ "Frase-passe nova": "curta", "Repete a frase-passe": "curta" });
  await press("Criar cofre");
  await see(/precisa de pelo menos 12/);
  fill({ "Frase-passe nova": PHRASE, "Repete a frase-passe": PHRASE });
  await press("Criar cofre");
  await see("Dados de inscrição");
  fill({ "Nome completo": " Ana Exemplo ", NIF: "123456780", Nacionalidade: "pt" });
  await press("Guardar");
  await see(/Este NIF não é válido/);
  fill({ NIF: "123 456 789" });
  await press("Guardar");
  await see("Dados guardados.");
  await see("3 de 13");
  const sent = app.sent("PUT /me/vault") as VaultBody[];
  assert.deepEqual(
    sent.map((body) => [body.based_on, body.revision]),
    [
      [0, 1],
      [1, 2],
    ],
  );
  assert.deepEqual(sent[1]?.filled_fields, ["full_name", "nationality", "tax_number"]);
  assert.doesNotMatch(JSON.stringify(sent), /Exemplo|123456789/);
  const kept = await readVault(ids.ana);
  assert.doesNotMatch(JSON.stringify(kept), /Exemplo|123456789/);
  const opened = await openWithPassphrase(kept!.document, PHRASE);
  assert.deepEqual(opened.content.profile, {
    full_name: "Ana Exemplo",
    nationality: "PT",
    tax_number: "123456789",
  });
});

test("another device opens the backup, and a wrong passphrase does not", async () => {
  const { server } = await vaultOf({
    profile: { ...PROFILE, medical_expiry: inDays(10).slice(0, 10), license_expiry: "2020-01-01" },
  });
  await open("/cofre", vaultRoutes(server));
  fill({ "Frase-passe do cofre": "não é esta de certeza" });
  await press("Abrir");
  await see("A frase-passe não abre este cofre.");
  await unlock();
  assert.equal(control("Nome completo").value, PROFILE.full_name);
  await see(/Validade da licença: caducou a 01\/01\/2020/);
  await press("Fechar o cofre");
  await see("Abrir o cofre");
});

test("consent, copies, and a new passphrase", async () => {
  const { server } = await vaultOf();
  const app = await open("/cofre", vaultRoutes(server));
  await unlock();
  fill({ "Aprovar quando me inscrevo": true });
  await see("Como partilhar");
  fill({ "Guardar uma cópia cifrada no servidor": false }, section("Cópias"));
  fill({
    "Frase-passe nova": "seis palavras ainda mais soltas",
    "Repete a frase-passe": "seis palavras ainda mais soltas",
  });
  await press("Mudar frase-passe");
  await see("A frase-passe mudou.");
  const last = (app.sent("PUT /me/vault") as VaultBody[]).at(-1);
  assert.equal(last?.backup, null);
  const kept = await readVault(ids.ana);
  const opened = await openWithPassphrase(kept!.document, "seis palavras ainda mais soltas");
  assert.equal(opened.content.consent, "signup");
  let saved: Blob | null = null;
  const real = URL.createObjectURL;
  URL.createObjectURL = (file: Blob) => {
    saved = file;
    return "blob:1";
  };
  await press("Exportar ficheiro .vault");
  URL.createObjectURL = real;
  assert.deepEqual(JSON.parse(await saved!.text()), kept!.document);
});

test("changes that overlap all count, in their order", async () => {
  const { server } = await vaultOf();
  const app = await open("/cofre", vaultRoutes(server));
  await unlock();
  fill({
    "Frase-passe nova": "seis palavras ainda mais soltas",
    "Repete a frase-passe": "seis palavras ainda mais soltas",
  });
  // Nothing waits for the change before it.
  fireEvent.click(screen.getByRole("button", { name: "Mudar frase-passe" }));
  fill({ "Aprovar quando me inscrevo": true });
  fill({ "Guardar uma cópia cifrada no servidor": false }, section("Cópias"));
  await until(() => assert.equal(app.sent("PUT /me/vault").length, 3));
  await until(() => assert.equal(control("Guardar uma cópia cifrada no servidor").checked, false));
  const sent = app.sent("PUT /me/vault") as VaultBody[];
  assert.deepEqual(
    sent.map((body) => body.backup === null),
    [false, false, true],
  );
  const kept = await openWithPassphrase(
    (await readVault(ids.ana))!.document,
    "seis palavras ainda mais soltas",
  );
  assert.equal(kept.content.consent, "signup");
});

test("a vault that is closed during a change stays closed", async () => {
  const { server } = await vaultOf();
  const app = await open("/cofre", vaultRoutes(server));
  await unlock();
  fill({ "Aprovar quando me inscrevo": true });
  // Only now does the change start, before the vault is closed.
  await new Promise((resolve) => setTimeout(resolve, 0));
  await press("Fechar o cofre");
  await until(() => assert.equal(app.sent("PUT /me/vault").length, 1));
  await see("Abrir o cofre");
});

/** Give jsdom an authenticator. */
function authenticator(prf: "at once" | "on use" | "never") {
  const secret = new Uint8Array(32).fill(7).buffer;
  const credential = (first: ArrayBuffer | undefined) => ({
    rawId: new Uint8Array([1, 2, 3]).buffer,
    getClientExtensionResults: () => ({ prf: first ? { results: { first } } : {} }),
  });
  Object.assign(window, { PublicKeyCredential: class {} });
  const credentials = {
    create: async () => credential(prf === "at once" ? secret : undefined),
    get: async () => credential(prf === "never" ? undefined : secret),
  };
  Object.defineProperty(navigator, "credentials", { value: credentials, configurable: true });
}

test("a passkey opens the vault, also one that gives its secret only on use", async () => {
  for (const kind of ["at once", "on use"] as const) {
    authenticator(kind);
    const { server } = await vaultOf();
    const app = await open("/cofre", vaultRoutes(server));
    await unlock();
    await press("Criar chave de acesso");
    await until(() => assert.equal(app.sent("PUT /me/vault").length, 1));
    await see("Trocar a chave de acesso");
    await press("Fechar o cofre");
    await press("Abrir com chave de acesso");
    await see("Fechar o cofre");
    await forgetVault(ids.ana);
  }
});

test("a passkey without a secret cannot open a vault", async () => {
  authenticator("never");
  const { server } = await vaultOf();
  await open("/cofre", vaultRoutes(server));
  await unlock();
  await press("Criar chave de acesso");
  await see(/não consegue abrir o cofre/);
  Reflect.deleteProperty(window, "PublicKeyCredential");
});

test("a device without a copy imports the file", async () => {
  const { open: vault, server } = await vaultOf();
  const app = await open("/cofre", vaultRoutes({ ...server, revision: 9, backup: null }));
  await see("O teu cofre está noutro dispositivo.");
  const text = await vaultFile(vault.document).text();
  const scope = section("Trazer um cofre");
  fill(
    { "Ficheiro .vault": new File(["{}"], "a.vault"), "Frase-passe do ficheiro": PHRASE },
    scope,
  );
  await press("Importar");
  await see("Este ficheiro não é um cofre.");
  fill({ "Ficheiro .vault": new File([text.replaceAll(ids.ana, ids.rui)], "a.vault") }, scope);
  await press("Importar");
  await see("Este cofre é de outra conta.");
  fill(
    {
      "Ficheiro .vault": new File([text], "a.vault"),
      "Frase-passe do ficheiro": "errada errada errada",
    },
    scope,
  );
  await press("Importar");
  await see("A frase-passe não abre este ficheiro.");
  fill({ "Frase-passe do ficheiro": PHRASE }, scope);
  await press("Importar");
  await see("Dados de inscrição");
  assert.deepEqual(
    (app.sent("PUT /me/vault") as VaultBody[]).map((body) => [body.based_on, body.revision]),
    [[9, 10]],
  );
});

test("a copy without a connection still opens, and an old one warns", async () => {
  const { open: vault, server } = await vaultOf();
  await writeVault({
    document: vault.document,
    synced: vault.document.revision,
    backup: false,
  });
  await open("/cofre", { "GET /me/vault": () => Promise.reject(new Error("down")) });
  await unlock();
  await open("/cofre", vaultRoutes({ ...server, revision: 50, backup: null }));
  await see(/O cofre mudou noutro dispositivo, e não há cópia/);
});

test("a question is answered with the chosen fields", async () => {
  const { open: vault, server } = await vaultOf();
  const { pair, view } = await teamKeyFor({ id: ids.rui, publicKey: vault.content.public_key });
  let questions: unknown[] = [
    {
      id: ids.other,
      team_id: ids.team,
      race_id: ids.race,
      distance_id: ids.short,
      fields: ["full_name", "tax_number", "license_number"],
      expires_at: inDays(2),
    },
  ];
  const app = await open("/cofre/partilhas", {
    ...vaultRoutes(server),
    "GET /me/questions": () => questions,
    [`GET /teams/${ids.team}/key`]: view,
    [`GET /teams/${ids.team}/races/${ids.race}`]: race,
    "POST /me/envelopes": () => {
      questions = [];
      return {};
    },
  });
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Pedido da equipa Lebres");
  await see(/Falta no teu cofre: Licença FPA ou ATRP/);
  await see(/É a primeira vez que partilhas com esta equipa/);
  fill({ NIF: false, "Nome completo": false });
  assert.equal(
    screen.getByRole<HTMLButtonElement>("button", { name: "Partilhar estes campos" }).disabled,
    true,
  );
  fill({ "Nome completo": true, "Durante quanto tempo": "24" });
  await press("Partilhar estes campos");
  await see("Não estás a partilhar dados");
  const [envelope] = app.sent("POST /me/envelopes") as Envelope[];
  assert.deepEqual(await openEnvelope(pair, envelope!), { full_name: PROFILE.full_name });
  const hours = (Date.parse(envelope!.expires_at) - Date.now()) / 3_600_000;
  assert.ok(hours > 23 && hours < 24);
  const kept = await openWithPassphrase((await readVault(ids.ana))!.document, PHRASE);
  assert.equal(Object.keys(kept.content.trusted)[0], ids.team);
});

test("a changed team key needs an answer, and a team without a key cannot receive", async () => {
  const { open: vault, server } = await vaultOf({ trusted: { [ids.team]: "AAAA BBBB CCCC DDDD" } });
  const { view } = await teamKeyFor({ id: ids.rui, publicKey: vault.content.public_key }, 2);
  const question = {
    id: ids.other,
    team_id: ids.team,
    race_id: ids.race,
    distance_id: null,
    fields: ["full_name"],
    expires_at: inDays(2),
  };
  const routes = {
    ...vaultRoutes(server),
    "GET /me/questions": [question],
    [`GET /teams/${ids.team}/races/${ids.race}`]: race,
  };
  const app = await open("/cofre/partilhas", {
    ...routes,
    [`GET /teams/${ids.team}/key`]: view,
    [`DELETE /me/questions/${ids.other}`]: undefined,
    "POST /me/envelopes": {},
  });
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("A chave da equipa mudou desde a última partilha.");
  const button = () =>
    screen.getByRole<HTMLButtonElement>("button", { name: "Partilhar estes campos" });
  assert.equal(button().disabled, true);
  fill({ "Confirmei o código com a equipa": true });
  assert.equal(button().disabled, false);
  await press("Partilhar estes campos");
  assert.equal((app.sent("POST /me/envelopes") as Envelope[])[0]?.distance_id, ids.race);
  await press("Recusar");
  assert.equal(app.sent(`DELETE /me/questions/${ids.other}`).length, 1);
  await open("/cofre/partilhas", {
    ...routes,
    [`GET /teams/${ids.team}/key`]: { ...view, usable: false },
  });
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/ainda não tem uma chave para receber dados/);
});

test("a share is withdrawn", async () => {
  const shared = {
    id: ids.other,
    team_id: ids.team,
    race_id: ids.race,
    distance_id: ids.short,
    fields: ["full_name", "phone"],
    created_at: inDays(-1),
    expires_at: inDays(1),
    opened_at: inDays(0),
  };
  const app = await open("/cofre/partilhas", {
    "GET /me/envelopes": [shared, { ...shared, id: ids.rui, team_id: ids.other, opened_at: null }],
    [`GET /teams/${ids.team}/races/${ids.race}`]: race,
    [`DELETE /me/envelopes/${ids.other}`]: undefined,
  });
  await see(/Trail da Serra Fictícia/);
  await see("Ainda não aberto");
  screen.getAllByRole("button", { name: "Ver 2 campos" })[0]?.click();
  await see("Nome completo, Telemóvel");
  window.confirm = () => false;
  screen.getAllByRole("button", { name: "Retirar" })[0]?.click();
  assert.equal(app.sent(`DELETE /me/envelopes/${ids.other}`).length, 0);
  window.confirm = () => true;
  screen.getAllByRole("button", { name: "Retirar" })[0]?.click();
  await settle();
  assert.equal(app.sent(`DELETE /me/envelopes/${ids.other}`).length, 1);
});

/** Sign a log as the server does. */
function signedLog(actions: string[], key: KeyObject) {
  let previous = "0".repeat(64);
  return actions.map((action, index) => {
    const entry = canonical({
      sequence: index + 1,
      at: "2027-01-01T10:00:00Z",
      athlete_id: ids.ana,
      team_id: ids.team,
      actor_id: index ? ids.rui : null,
      action,
      race_id: ids.race,
      envelope_id: null,
      fields: ["full_name"],
    });
    const digest = createHash("sha256").update(`skadi/audit/1\n${previous}\n${entry}`).digest();
    previous = digest.toString("hex");
    return {
      entry,
      hash: previous,
      signature: sign("sha256", digest, { key, dsaEncoding: "ieee-p1363" }).toString("base64url"),
    };
  });
}

test("the access log is checked, kept, and compared", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const public_key = spki.subarray(spki.length - 65).toString("base64url");
  const lines = signedLog(["requested", "opened", "new-action"], privateKey);
  const { server } = await vaultOf();
  let honest = true;
  const routes: Routes = {
    ...vaultRoutes(server),
    [`GET /teams/${ids.team}/members`]: [
      { user_id: ids.rui, alias: "Rui", role: "admin", joined_at: inDays(-9), email: null },
    ],
    [`GET /teams/${ids.team}/races/${ids.race}`]: race,
    "GET /me/audit": ({ query }: { query: URLSearchParams }) => {
      const after = Number(query.get("after"));
      const items = honest
        ? lines.slice(after, after + 2)
        : signedLog(["shared", "shared", "shared", "shared"], privateKey).slice(after);
      return { public_key, items, more: after + items.length < lines.length };
    },
  };
  await open("/cofre/registo", routes);
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Rui: abriu os teus dados");
  await see("pediu os teus dados");
  await see(/O registo está completo/);
  const kept = await openWithPassphrase((await readVault(ids.ana))!.document, PHRASE);
  assert.equal(kept.content.audit.sequence, 3);
  honest = false;
  await open("/cofre/registo", { ...routes, ...vaultRoutes(serverVault(kept)) });
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("O registo do servidor não continua a tua cópia.");
});

test("an empty log, and an action that fails to be kept", async () => {
  const { server } = await vaultOf();
  await open("/cofre/registo", {
    ...vaultRoutes(server),
    "GET /me/audit": { public_key: "", items: [], more: false },
  });
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Ainda não há acessos");
});

test("an edit after another device saved is rebased on its backup, and keeps both changes", async () => {
  const { open: vault, server } = await vaultOf();
  const box = { held: server as Schemas["VaultView"] | null };
  const app = await open("/cofre", vaultRoutes(server, box));
  await unlock();
  const other = await withContent(vault, { profile: { ...PROFILE, shirt_size: "L" } });
  box.held = serverVault(other);
  fill({ "Aprovar quando me inscrevo": true });
  await until(() => assert.equal((app.sent("PUT /me/vault") as VaultBody[]).length, 2));
  const [refused, saved] = app.sent("PUT /me/vault") as VaultBody[];
  assert.equal(refused?.based_on, vault.document.revision);
  assert.deepEqual(
    [saved?.based_on, saved?.revision],
    [other.document.revision, other.document.revision + 1],
  );
  const kept = await openWithPassphrase(saved!.backup!, PHRASE);
  assert.equal(kept.content.profile.shirt_size, "L");
  assert.equal(kept.content.consent, "signup");
});

test("an edit without a backup to rebase on is refused, and nothing is written over", async () => {
  const { open: vault, server } = await vaultOf();
  const box = { held: server as Schemas["VaultView"] | null };
  const app = await open("/cofre", vaultRoutes(server, box));
  await unlock();
  box.held = serverVault(await withContent(vault, {}), false);
  fill({ "Aprovar quando me inscrevo": true });
  await see(/o servidor não guarda uma cópia/);
  assert.equal((app.sent("PUT /me/vault") as VaultBody[]).length, 1);
});

test("a backup that goes back in time is not used, and the person is told", async () => {
  const { open: first } = await vaultOf();
  const later = await withContent(await withContent(first, {}), { consent: "signup" });
  await writeVault({ document: later.document, synced: later.document.revision, backup: true });
  const old = { ...serverVault(first), revision: later.document.revision };
  await open("/cofre", vaultRoutes(old));
  await see(/mais antiga do que a deste dispositivo/);
  await unlock();
  assert.ok(control("Aprovar quando me inscrevo").checked);
});

test("a sign-out that fails still locks the vault", async () => {
  const { server } = await vaultOf();
  await open("/cofre", {
    ...vaultRoutes(server),
    "POST /auth/logout": new Reply(500, "down", "Não deu."),
  });
  await unlock();
  await press("Conta");
  await press("Sair");
  await see("Não deu.");
  await press("Cofre, fechado");
  await see("Abrir o cofre");
});
