import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { fireEvent, screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { sealEnvelope } from "../../crypto/envelope.ts";
import type { FieldName, Profile } from "../../crypto/vault.ts";
import { registrationTable, shown } from "../../enrollments.ts";
import { fill, open, press, Reply, section, see, until, type Routes } from "../../test/app.tsx";
import { enrollment, ids, inDays, me, race, teamPath } from "../../test/data.ts";
import { PHRASE, PROFILE, teamKeyFor, vaultOf } from "../../test/people.ts";
import { forgetVault } from "../../vault/store.ts";

afterEach(() => forgetVault(ids.ana));

const PAGE = `${teamPath}/provas/${ids.race}/inscricoes`;
const T = `/teams/${ids.team}`;
const LIST = `GET ${T}/season/${ids.race}/enrollments`;

const rui: Schemas["EnrollmentView"] = {
  ...enrollment,
  id: ids.other,
  user_id: ids.rui,
  alias: "Rui",
  status: "approved",
  federated: true,
  bib: "77",
  today: null,
  quoted_price_cents: null,
  actual_price_cents: 1500,
  data: "awaiting_approval",
  distance_name: "",
};
const eva: Schemas["EnrollmentView"] = {
  ...enrollment,
  id: ids.long,
  user_id: ids.long,
  alias: "Eva",
  status: "cancelled",
};

const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": me("admin"),
  [`GET ${T}/races/${ids.race}`]: race,
  [LIST]: [enrollment, rui, eva],
  ...change,
});

test("an admin moves several enrollments, each only to a state that can follow", async () => {
  const app = await open(PAGE, routes({ [`POST ${T}/enrollments/progress`]: undefined }));
  const costs = section("Custos desta prova");
  assert.ok(within(costs).getByText(/35,50/));
  assert.ok(screen.getByText(/O preço sobe para 22,00/));
  assert.ok(screen.getByText("À espera de resposta"));
  fireEvent.click(screen.getByRole("checkbox", { name: /^Ana/ }));
  await press("Aprovar (1)");
  assert.deepEqual(app.sent(`POST ${T}/enrollments/progress`), [
    { enrollment_ids: [ids.enrollment], status: "approved" },
  ]);
  fireEvent.click(screen.getByRole("checkbox", { name: /^Ana/ }));
  assert.ok(screen.getByText(/Escolhe atletas para aprovar/));
  fill({ "Escolher todos": true });
  await press("Cancelar (2)");
  await press("Reabrir (1)");
  assert.deepEqual(app.sent(`POST ${T}/enrollments/progress`).slice(1), [
    { enrollment_ids: [ids.enrollment, ids.other], status: "cancelled" },
    { enrollment_ids: [ids.long], status: "interested" },
  ]);
  fill({ "Desmarcar todos": false });
  assert.equal(screen.queryByRole("button", { name: /Cancelar/ }), null);
});

test("an admin writes the price, the share, the payment, and the bib", async () => {
  const name = `PATCH ${T}/enrollments/${ids.enrollment}`;
  const app = await open(PAGE, routes({ [name]: new Reply(409, "wrong_order", "Não pode.") }));
  const form = screen.getByText("Alterar a inscrição de Ana").closest("details")!;
  fill(
    {
      Estado: "approved",
      Pagamento: "paid_by_team",
      Dorsal: "12",
      "Preço pago (€)": "19.99",
      "Parte da equipa (€)": "",
    },
    form,
  );
  await press("Guardar", form);
  await see("Não pode.");
  fill(
    { Estado: "interested", Dorsal: "", "Preço pago (€)": "", "Parte da equipa (€)": "10" },
    form,
  );
  await press("Guardar", form);
  assert.deepEqual(app.sent(name), [
    {
      payment: "paid_by_team",
      bib: "12",
      actual_price_cents: 1999,
      team_share_cents: null,
      status: "approved",
    },
    { payment: "paid_by_team", bib: null, actual_price_cents: null },
  ]);
});

test("an admin asks only for the fields that the form needs", async () => {
  const app = await open(PAGE, routes({ [`POST ${T}/envelopes/ask`]: undefined }));
  fill({ "Escolher todos": true });
  const box = section("Pedir dados");
  fill({ NIF: false, "Cartão de Cidadão ou BI": false, Refeição: true }, box);
  await press("Pedir a Ana, Rui", box);
  await see("Pedido enviado.");
  const [sent] = app.sent(`POST ${T}/envelopes/ask`) as [Schemas["Question"]];
  assert.deepEqual(sent.enrollment_ids, [ids.enrollment, ids.other]);
  assert.ok(sent.fields.includes("meal_preference"));
  assert.ok(!sent.fields.includes("tax_number"));
});

async function envelope(
  publicKey: string,
  row: Schemas["EnrollmentView"],
  profile: Profile,
): Promise<Schemas["EnvelopeBody"]> {
  const address = {
    id: crypto.randomUUID(),
    team_id: ids.team,
    team_key_version: 1,
    race_id: ids.race,
    distance_id: ids.short,
    athlete_id: row.user_id,
    fields: Object.keys(profile) as FieldName[],
    expires_at: inDays(2),
  };
  return (await sealEnvelope(publicKey, address, profile)) as Schemas["EnvelopeBody"];
}

test("shared data opens only in the browser, and an export is reported before the file exists", async (t) => {
  const { open: vault, server } = await vaultOf();
  const { pair, view } = await teamKeyFor({ id: ids.ana, publicKey: vault.content.public_key });
  const ready = [
    { ...enrollment, data: "ready", data_until: inDays(2) },
    { ...rui, data: "ready", data_until: inDays(2) },
    { ...eva, status: "approved", data: "ready", data_until: inDays(2) },
  ];
  const good = await envelope(pair.publicKey, enrollment, PROFILE);
  const changed = { ...(await envelope(pair.publicKey, rui, PROFILE)), race_id: ids.other };
  const app = await open(
    PAGE,
    routes({
      "GET /me/vault": server,
      [LIST]: ready,
      [`GET ${T}/key`]: view,
      [`POST ${T}/envelopes/open`]: [good, changed],
      [`POST ${T}/envelopes/exported`]: undefined,
    }),
  );
  await see("Frase-passe do cofre");
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir", section("Dados partilhados"));
  await see("Abrir dados");
  await press("Abrir dados");
  await see("Ana Exemplo da Silva");
  await see(/Não foi possível abrir os dados de: Rui, Eva/);
  assert.ok(screen.getByText("Feminino"));

  const files: { name: string; blob: Blob }[] = [];
  t.mock.method(URL, "createObjectURL", (blob: Blob) => {
    files.push({ name: "", blob });
    return "blob:x";
  });
  t.mock.method(
    window.HTMLAnchorElement.prototype,
    "click",
    function click(this: HTMLAnchorElement) {
      files.at(-1)!.name = this.download;
    },
  );
  const asked: string[] = [];
  t.mock.method(window, "confirm", (question: string) => (asked.push(question), true));
  await press("Exportar CSV");
  await until(() => assert.equal(files.length, 1));
  assert.match(
    asked[0]!,
    /Vais guardar 1 linha com os campos: .*Nome.*O ficheiro não fica cifrado/,
  );
  // Whoever says no gets no file, and the log is not written.
  t.mock.method(window, "confirm", () => false);
  await press("Exportar XLSX");
  assert.equal(files.length, 1);
  t.mock.method(window, "confirm", () => true);
  await press("Exportar XLSX");
  await until(() => assert.equal(files.length, 2));
  assert.deepEqual(
    files.map((file) => file.name),
    ["inscricoes.csv", "inscricoes.xlsx"],
  );
  assert.match(await files[0]!.blob.text(), /"Ana";"Curto";"Não";"Ana Exemplo da Silva"/);
  assert.deepEqual(app.sent(`POST ${T}/envelopes/exported`)[0], {
    enrollment_ids: [ids.enrollment],
  });

  app.server.table[`POST ${T}/envelopes/exported`] = new Reply(500, "down", "O registo falhou.");
  await press("Exportar CSV");
  await see("O registo falhou.");
  assert.equal(files.length, 2);
  // Nothing that was opened is sent anywhere.
  assert.equal(
    JSON.stringify(app.server.calls.map((call) => call.body)).includes("Ana Exemplo"),
    false,
  );
  await press("Fechar dados");
  assert.equal(screen.queryByText("Ana Exemplo da Silva"), null);
});

test("without a copy of the team key, opening says what to do", async () => {
  const { open: vault, server } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.ana, publicKey: vault.content.public_key });
  await open(
    PAGE,
    routes({
      "GET /me/vault": server,
      [LIST]: [{ ...enrollment, data: "ready" }],
      [`GET ${T}/key`]: { ...view, own_wrap: null },
    }),
  );
  await see("Frase-passe do cofre");
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir", section("Dados partilhados"));
  await see("Abrir dados");
  await press("Abrir dados");
  await see(/Não tens a chave da equipa/);
});

test("the table has only shared fields, with readable values", () => {
  assert.deepEqual(
    registrationTable([
      { row: { ...enrollment, federated: true }, profile: { gender: "X", shirt_size: "M" } },
    ]),
    [
      ["Atleta", "Distância", "Federado", "Género", "Tamanho da t-shirt"],
      ["Ana", "Curto", "Sim", "Outro", "M"],
    ],
  );
  assert.equal(shown("full_name"), "");
});

test("a race without enrollments says so", async () => {
  await open(PAGE, routes({ [LIST]: [] }));
  await see("Ainda ninguém se inscreveu");
});

test("the budget adds up the season by race and by athlete", async () => {
  const total = {
    enrollments: 2,
    total_cents: 4100,
    team_cents: 2000,
    athlete_cents: 2100,
    pending_cents: 1000,
  };
  const app = await open(
    `${teamPath}/orcamento?ano=2027`,
    routes({
      [`GET ${T}/budget`]: {
        races: [
          { id: ids.race, name: "Trail A", ...total },
          { id: ids.other, name: "Trail B", ...total },
        ],
        athletes: [{ id: ids.ana, name: "Ana", ...total }],
      },
    }),
  );
  assert.ok(within(section("Época")).getByText(/82,00/));
  assert.equal(screen.getByRole("link", { name: "Trail A" }).getAttribute("href"), PAGE);
  assert.ok(within(section("Por atleta")).getByText("Ana"));
  app.server.table[`GET ${T}/budget`] = { races: [], athletes: [] };
  await press("Ano seguinte");
  await see("Sem custos neste ano");
});
