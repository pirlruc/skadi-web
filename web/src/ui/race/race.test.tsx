import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { fireEvent, screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { openEnvelope, type Envelope } from "../../crypto/envelope.ts";
import { fill, open, press, Reply, section, see, settle, type Routes } from "../../test/app.tsx";
import { enrollment, ids, inDays, me, race, seasonRace, teamPath, terms } from "../../test/data.ts";
import { PHRASE, teamKeyFor, vaultOf } from "../../test/people.ts";
import { forgetVault } from "../../vault/store.ts";

afterEach(() => forgetVault(ids.ana));

const PAGE = `${teamPath}/provas/${ids.race}`;
const T = `/teams/${ids.team}`;
const R = `${T}/races/${ids.race}`;
const S = `${T}/season/${ids.race}`;

const past: Schemas["RaceView"] = { ...race, facts: { ...race.facts, start_date: "2026-05-02" } };

function routes(change: Routes = {}): Routes {
  return {
    [`GET ${R}`]: race,
    [`GET ${S}`]: seasonRace,
    [`GET ${R}/ratings`]: { average: null, items: [] },
    [`GET ${R}/changes`]: [
      { kind: "date_changed", old_value: "", new_value: "", detected_at: inDays(-2) },
    ],
    [`GET ${R}/distances/${ids.short}/elevation`]: {
      samples: [
        [0, 100],
        [7, 400],
        [15, 120],
      ],
    },
    [`GET ${S}/trips`]: [],
    [`GET ${T}/votes`]: [{ race_id: ids.race, yes: 1, maybe: 2, no: 0, mine: 2 }],
    ...change,
  };
}

test("a race page shows facts, documents, prices, the map, and the height profile", async () => {
  await open(PAGE, routes());
  await see("Trail da Serra Fictícia");
  assert.equal(
    screen.getByRole("link", { name: "Regulamento" }).getAttribute("href"),
    "https://example.invalid/regulamento.pdf",
  );
  assert.ok(within(section("Preços")).getByText(/\+ 2,50\s€ seguro/));
  assert.ok(within(section("Quem vai? (1)")).getByText(/Rui/));
  await see(/Nova data/);
  const chart = await screen.findByRole("img", { name: /Perfil de Curto: de 100 a 400 metros/ });
  chart.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
  fireEvent.pointerMove(chart, { clientX: 50 });
  await see(/^km 7\.0: 400 m/);
  fireEvent.pointerLeave(chart);
  await see("100 a 400 m de altitude");
  await press("Longo", section("Distâncias"));
  await see(/1\s?500 m/);
  assert.equal(screen.queryByRole("application", { name: /Mapa de Trail/ }), null);
  await press("Mostrar mapa");
  assert.ok(await screen.findByRole("application", { name: /Mapa de Trail/ }));
});

test("a race without a place, distances, or prices says so", async () => {
  const bare = {
    ...race,
    withdrawn: true,
    facts: {
      ...race.facts,
      latitude: null,
      longitude: null,
      municipality: "",
      district: "",
      start_time: null,
      distances: [],
      enrollment_windows: [],
      registration_url: "javascript:alert(1)",
    },
  };
  await open(PAGE, routes({ [`GET ${R}`]: bare, [`GET ${R}/changes`]: [] }));
  await see("Local por anunciar");
  await see(/já não está no calendário nacional/);
  await see(/ainda não anunciou as distâncias/);
  await see(/Não há um preço conhecido/);
  assert.equal(screen.queryByRole("link", { name: "Inscrições" }), null);
});

test("an athlete signs up without a vault, and the price follows the choice", async () => {
  const app = await open(PAGE, routes({ [`PUT ${S}/me`]: undefined }));
  const form = section("Inscrição");
  assert.ok(within(form).getAllByText(/20,50/).length > 0);
  assert.ok(within(form).getByText(/Sobe para 22,00/));
  fill({ "Tenho licença federativa": true }, form);
  assert.ok(within(form).getAllByText(/15,00/).length > 0);
  await press("Longo", form);
  await press("Quero ir", form);
  assert.deepEqual(app.sent(`PUT ${S}/me`), [{ distance_id: ids.long, federated: true }]);
});

test("a closed or cancelled race cannot be joined", async () => {
  await open(
    PAGE,
    routes({ [`GET ${S}`]: { ...seasonRace, terms: { ...terms, deadline: inDays(-1) } } }),
  );
  await see(/O prazo da equipa já terminou/);
  await open(
    PAGE,
    routes({
      [`GET ${R}`]: { ...race, facts: { ...race.facts, status: "cancelled" } },
      [`GET ${S}`]: { ...seasonRace, terms: { ...terms, deadline: null } },
    }),
  );
  await see(/A prova foi cancelada/);
});

test("somebody who signed up answers a question with encrypted data, and can leave", async () => {
  const { open: vault, server } = await vaultOf({ consent: "signup" });
  const { pair, view } = await teamKeyFor({ id: ids.rui, publicKey: vault.content.public_key });
  const mine = {
    ...enrollment,
    data: "awaiting_approval",
    data_fields: ["full_name", "shirt_size"],
  };
  const app = await open(
    PAGE,
    routes({
      "GET /me/vault": server,
      "PUT /me/vault": server,
      [`GET ${T}/key`]: view,
      [`GET ${S}`]: { ...seasonRace, mine },
      "POST /me/envelopes": {},
      [`DELETE ${S}/me`]: new Reply(409, "late", "Já é tarde."),
    }),
  );
  const box = section("A tua inscrição");
  assert.ok(within(box).getByText(/A equipa pediu os teus dados/));
  await press("Partilhar dados", box);
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("O que queres partilhar");
  await press("Partilhar", section("A tua inscrição"));
  await settle();
  const [sent] = app.sent("POST /me/envelopes") as [Envelope];
  assert.deepEqual(await openEnvelope(pair, sent), {
    full_name: "Ana Exemplo da Silva",
    shirt_size: "S",
  });
  await press("Já não vou");
  await see("Já é tarde.");
  await press("Mudar a inscrição");
  assert.ok(section("Inscrição"));
});

test("an open vault shares while signing up", async () => {
  const { open: vault, server } = await vaultOf({ consent: "signup" });
  const { view } = await teamKeyFor({ id: ids.rui, publicKey: vault.content.public_key });
  const app = await open(
    "/cofre",
    routes({
      "GET /me/vault": server,
      "PUT /me/vault": server,
      [`GET ${T}/key`]: view,
      [`PUT ${S}/me`]: undefined,
      "POST /me/envelopes": {},
      [`GET ${T}/season`]: [],
    }),
  );
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Fechar o cofre");
  await press("Skadi");
  // The season is empty, so the page comes from the list of all races.
  app.server.table[`GET ${T}/season`] = [];
  assert.match(app.place(), /equipas/);
});

test("an enrollment that the organizer has shows its costs only", async () => {
  await open(
    PAGE,
    routes({
      [`GET ${S}`]: {
        ...seasonRace,
        mine: { ...enrollment, status: "confirmed", bib: "123", distance_name: "", data: "ready" },
      },
    }),
  );
  const box = section("A tua inscrição");
  assert.ok(within(box).getByText("123"));
  assert.ok(within(box).getByText("Por escolher"));
  assert.ok(within(box).getByText(/fala com a equipa/));
  await open(
    PAGE,
    routes({
      [`GET ${S}`]: {
        ...seasonRace,
        mine: {
          ...enrollment,
          data: "ready",
          data_until: inDays(1),
          quoted_price_cents: null,
          team_share_cents: 0,
        },
      },
    }),
  );
  await see(/A equipa já pode abrir os teus dados, até/);
  await open(PAGE, routes({ [`GET ${S}`]: { ...seasonRace, mine: enrollment } }));
  await see(/ainda não tem os teus dados/);
});

test("a race that is not chosen gets votes, and the same answer takes a vote back", async () => {
  const app = await open(
    PAGE,
    routes({ [`GET ${S}`]: new Reply(404, "not_found"), [`PUT ${R}/vote`]: undefined }),
  );
  await see("1 pessoa quer ir, 2 talvez");
  await press("Quero ir");
  await press("Talvez");
  assert.deepEqual(app.sent(`PUT ${R}/vote`), [{ value: null }, { value: 1 }]);
});

test("cars and lodging can be offered, taken, and withdrawn", async () => {
  const host = { user_id: ids.rui, alias: "Rui" };
  const ana = { user_id: ids.ana, alias: "Ana" };
  const trip = {
    id: ids.other,
    kind: "car",
    place: "Benfica",
    starts_at: inDays(40),
    places: 2,
    notes: "Levo bolo",
    host,
    guests: [] as { user_id: string; alias: string }[],
  };
  const trips = [
    trip,
    { ...trip, id: ids.long, guests: [ana], places: 1 },
    { ...trip, id: ids.short, kind: "lodging", host: ana, starts_at: null, notes: "" },
    { ...trip, id: ids.rui, guests: [host], places: 1 },
  ];
  const app = await open(
    PAGE,
    routes({
      [`GET ${S}/trips`]: trips,
      [`POST ${S}/trips`]: trip,
      [`PUT ${T}/trips/${ids.other}/place`]: undefined,
      [`DELETE ${T}/trips/${ids.long}/place`]: undefined,
      [`DELETE ${T}/trips/${ids.short}`]: undefined,
    }),
  );
  const box = section("Boleias e alojamento");
  assert.equal(within(box).getAllByText(/2 de 2 lugares livres/).length, 2);
  await press("Ocupar um lugar", box);
  await press("Deixar o lugar", box);
  await press("Retirar oferta", box);
  assert.equal(app.sent(`PUT ${T}/trips/${ids.other}/place`).length, 1);
  assert.equal(app.sent(`DELETE ${T}/trips/${ids.long}/place`).length, 1);
  assert.equal(app.sent(`DELETE ${T}/trips/${ids.short}`).length, 1);
  await press("Oferecer lugares", box);
  fill(
    {
      "O quê": "lodging",
      Onde: " Casa na serra ",
      Quando: "2027-01-10T18:30",
      "Lugares para outros": "4",
      Notas: "com lareira",
    },
    box,
  );
  await press("Publicar", box);
  assert.deepEqual(app.sent(`POST ${S}/trips`), [
    {
      kind: "lodging",
      place: "Casa na serra",
      starts_at: "2027-01-10T18:30:00.000Z",
      places: 4,
      notes: "com lareira",
    },
  ]);
  await press("Oferecer lugares", box);
  await press("Cancelar", box);
  assert.ok(within(box).getByRole("button", { name: "Oferecer lugares" }));
});

test("after a race, people rate it", async () => {
  const known = {
    user_id: ids.ana,
    alias: "Ana",
    year: 2026,
    overall: 5,
    course: 4,
    aid_stations: null,
    organization: null,
    value_for_money: null,
    tips: "Levar luvas",
  };
  const save = `PUT ${R}/ratings/me`;
  const app = await open(
    PAGE,
    routes({
      [`GET ${R}`]: past,
      [`GET ${R}/ratings`]: { average: 4.5, items: [known] },
      [save]: undefined,
      [`DELETE ${R}/ratings/me`]: undefined,
    }),
  );
  const box = section("Opiniões da equipa");
  assert.ok(within(box).getByText("Levar luvas", { selector: "p" }));
  assert.ok(within(box).getByText("Percurso e marcação: 4"));
  fill({ "No geral": "3", Abastecimentos: "2", "Dicas para quem for": "Ir cedo" }, box);
  await press("Guardar opinião", box);
  assert.deepEqual(app.sent(save), [
    {
      overall: 3,
      course: 4,
      aid_stations: 2,
      organization: null,
      value_for_money: null,
      tips: "Ir cedo",
    },
  ]);
  await press("Apagar", box);
  assert.equal(app.sent(`DELETE ${R}/ratings/me`).length, 1);
  assert.ok(screen.getByRole("link", { name: "Resultados da equipa" }));
  await open(PAGE, routes({ [`GET ${R}`]: past }));
  await see("Dar a minha opinião");
});

test("an admin chooses a race with a deadline and a subsidy", async () => {
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": me("admin"),
      [`GET ${S}`]: new Reply(404, "not_found"),
      [`PUT ${S}`]: undefined,
    }),
  );
  const box = section("Decisão da equipa");
  assert.notEqual((within(box).getByLabelText("Prazo da equipa") as HTMLInputElement).value, "");
  fill({ "Prazo da equipa": "2027-01-10T18:30", Comparticipação: "cap" }, box);
  fill(
    {
      "Valor por atleta, em euros": "12,5",
      Prioridade: "2",
      Curto: true,
      "Notas para a equipa": "Vamos todos",
    },
    box,
  );
  await press("Juntar à época", box);
  assert.deepEqual(app.sent(`PUT ${S}`), [
    {
      stage: "selected",
      deadline: "2027-01-10T18:30:00.000Z",
      distance_ids: [ids.short],
      subsidy_kind: "cap",
      subsidy_value: 1250,
      priority: 2,
      quality: 0,
      notes: "Vamos todos",
    },
  ]);
});

test("an admin changes the terms or removes the race", async () => {
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": me("admin"),
      [`PUT ${S}`]: undefined,
      [`DELETE ${S}`]: new Reply(409, "in_use", "Há inscrições."),
    }),
  );
  const box = section("Decisão da equipa");
  fill({ Comparticipação: "percent" }, box);
  fill({ Percentagem: "50" }, box);
  await press("Guardar", box);
  fill({ Comparticipação: "none" }, box);
  await press("Guardar", box);
  const sent = app.sent(`PUT ${S}`) as Schemas["TermsBody"][];
  assert.deepEqual(
    sent.map((body) => [body.subsidy_kind, body.subsidy_value]),
    [
      ["percent", 50],
      ["none", 0],
    ],
  );
  await press("Tirar da época", box);
  await see("Há inscrições.");
  assert.ok(screen.getByRole("link", { name: "Gerir inscrições" }));
});

test("an athlete reads the notes of the team, and an expensive race has no subsidy", async () => {
  await open(
    PAGE,
    routes({
      [`GET ${S}`]: {
        ...seasonRace,
        terms: {
          ...terms,
          notes: "Encontro às 7",
          subsidy_kind: "percent",
          subsidy_value: 50,
          distance_ids: [],
        },
      },
    }),
  );
  await see("Encontro às 7");
  assert.ok(within(section("Inscrição")).getAllByText(/10,25/).length > 0);
});

test("an admin adds a race that the calendar does not have", async () => {
  const app = await open(
    `${teamPath}/provas/nova`,
    routes({ "GET /auth/me": me("admin"), [`POST ${T}/races`]: race }),
  );
  fill({
    Nome: "Treino Longo",
    Data: "2027-03-07",
    Hora: "08:00",
    Concelho: "Mafra",
    "Nome da distância": "Única",
    Quilómetros: "21,1",
    "Subida (m)": "400",
    Latitude: "38,9",
    Longitude: "-9,3",
  });
  await press("Acrescentar distância");
  await press("Tirar a distância 2");
  await press("Acrescentar fase");
  fill({
    "Nome da fase": "Normal",
    Abre: "2027-01-01T00:00",
    Fecha: "2027-02-28T23:59",
    "Preço (€)": "10",
  });
  await press("Acrescentar fase");
  await press("Tirar a fase 2");
  await press("Guardar prova");
  const [body] = app.sent(`POST ${T}/races`) as [Schemas["CustomRace"]];
  assert.deepEqual(body.distances, [
    { id: null, name: "Única", distance_km: 21.1, elevation_gain_m: 400 },
  ]);
  assert.deepEqual(body.phases, [
    {
      phase_name: "Normal",
      opens_at: "2027-01-01T00:00:00.000Z",
      closes_at: "2027-02-28T23:59:00.000Z",
      price_eur: 10,
    },
  ]);
  assert.deepEqual(
    [body.name, body.latitude, body.longitude, body.official_url, body.district],
    ["Treino Longo", 38.9, -9.3, null, "Lisboa"],
  );
  assert.equal(app.place(), PAGE);
});

test("an admin changes or deletes a race of the team", async () => {
  const own = { ...race, custom: true };
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": me("admin"),
      [`GET ${R}`]: own,
      [`PUT ${R}`]: own,
      [`DELETE ${R}`]: new Reply(409, "race_in_use", "A prova está na época."),
    }),
  );
  await press("Editar prova");
  fill({ Nome: "Outro nome" });
  await press("Guardar prova");
  const [body] = app.sent(`PUT ${R}`) as [Schemas["CustomRace"]];
  assert.equal(body.name, "Outro nome");
  assert.deepEqual(body.distances?.[0], {
    id: ids.short,
    name: "Curto",
    distance_km: 15,
    elevation_gain_m: 600,
    elevation_loss_m: 590,
    gpx_url: "https://example.invalid/15.gpx",
  });
  await press("Editar prova");
  await press("Apagar prova");
  await see("A prova está na época.");
  app.server.table[`DELETE ${R}`] = undefined;
  app.server.table[`GET ${T}/season`] = [];
  await press("Apagar prova");
  assert.equal(app.place(), teamPath);
});
