import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { takeTeamKey } from "../../crypto/envelope.ts";
import { newKeyPair } from "../../crypto/primitives.ts";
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
import { card, enrollment, ids, inDays, me, teamPath, terms } from "../../test/data.ts";
import { PHRASE, teamKeyFor, vaultOf } from "../../test/people.ts";
import { ownKeys } from "../../vault/content.ts";
import { forgetVault } from "../../vault/store.ts";

afterEach(() => forgetVault(ids.ana));

const T = `/teams/${ids.team}`;
const people = [
  {
    user_id: ids.ana,
    alias: "Ana",
    role: "admin",
    joined_at: inDays(-9),
    email: "ana@example.org",
  },
  {
    user_id: ids.rui,
    alias: "Rui",
    role: "athlete",
    joined_at: inDays(-3),
    email: "rui@example.org",
  },
];
const none: Schemas["KeyView"] = {
  version: 0,
  public_key: null,
  usable: false,
  own_wrap: null,
  admins: [],
};

const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": me("admin"),
  [`GET ${T}/members`]: people,
  [`GET ${T}/invitations`]: [
    { id: ids.other, email: "eva@example.org", role: "admin", expires_at: inDays(5) },
  ],
  [`GET ${T}/key`]: none,
  [`GET ${T}`]: {
    id: ids.team,
    name: "Lebres",
    home_label: "Alvalade",
    home_lat: 38.75,
    home_lon: -9.14,
    role: "admin",
  },
  ...change,
});

test("an admin manages people, invitations, and the settings", async () => {
  const app = await open(
    `${teamPath}/membros`,
    routes({
      [`PUT ${T}/members/${ids.rui}`]: undefined,
      [`DELETE ${T}/members/${ids.rui}`]: new Reply(409, "last_admin", "Não pode ser."),
      [`POST ${T}/invitations`]: {},
      [`DELETE ${T}/invitations/${ids.other}`]: undefined,
      [`PUT ${T}`]: {},
    }),
  );
  await press("Tornar administrador: Rui");
  assert.deepEqual(app.sent(`PUT ${T}/members/${ids.rui}`), [{ role: "admin" }]);
  await press("Remover Rui");
  await see("Não pode ser.");
  const invitations = section("Convites");
  fill({ "E-mail": "novo@example.org", Papel: "admin" }, invitations);
  await press("Convidar", invitations);
  await see("O convite já vai a caminho.");
  assert.deepEqual(app.sent(`POST ${T}/invitations`), [
    { email: "novo@example.org", role: "admin" },
  ]);
  await press("Cancelar convite de eva@example.org");
  assert.equal(app.sent(`DELETE ${T}/invitations/${ids.other}`).length, 1);
  fill(
    { Nome: "Lebres Novas", "Local da base": "Porto", Latitude: "41,15", Longitude: "-8.6" },
    section("Definições"),
  );
  await press("Guardar", section("Definições"));
  assert.deepEqual(app.sent(`PUT ${T}`), [
    { name: "Lebres Novas", home_label: "Porto", home_lat: 41.15, home_lon: -8.6 },
  ]);
});

test("an athlete sees the team and can leave, but reaches no admin page", async () => {
  const app = await open(
    `${teamPath}/membros`,
    routes({
      "GET /auth/me": me(),
      [`DELETE ${T}/members/${ids.ana}`]: undefined,
      [`GET ${T}/season`]: [],
    }),
  );
  assert.equal(screen.queryByText("Convites"), null);
  await press("Sair da equipa");
  assert.equal(app.sent(`DELETE ${T}/members/${ids.ana}`).length, 1);
  for (const path of ["orcamento", "historico", "pontuacao", "provas/nova"]) {
    await open(`${teamPath}/${path}`, routes({ "GET /auth/me": me() }));
    await see("Página não encontrada");
  }
  await open(`/equipas/${ids.other}`, routes());
  await see("Página não encontrada");
});

test("the team key is created on the device, with a copy for every admin with a vault", async () => {
  const { open: vault, server } = await vaultOf();
  const rui = await newKeyPair();
  const admins = [
    { user_id: ids.ana, alias: "Ana", public_key: vault.content.public_key, has_key: false },
    { user_id: ids.rui, alias: "Rui", public_key: rui.publicKey, has_key: false },
    { user_id: ids.other, alias: "Eva", public_key: null, has_key: false },
  ];
  const app = await open(
    `${teamPath}/membros`,
    routes({
      "GET /me/vault": server,
      [`GET ${T}/key`]: { ...none, admins },
      [`POST ${T}/key`]: undefined,
    }),
  );
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/A equipa ainda não tem chave/);
  await press("Criar chave da equipa");
  await until(() => assert.equal(app.sent(`POST ${T}/key`).length, 1));
  const [body] = app.sent(`POST ${T}/key`) as [Schemas["KeyBody"]];
  assert.deepEqual(
    body.wraps.map((wrap) => wrap.user_id),
    [ids.ana, ids.rui],
  );
  const taken = await takeTeamKey(
    rui,
    body.wraps[1]!.sealed,
    { id: ids.team, version: 1, publicKey: body.public_key },
    ids.rui,
  );
  assert.equal(taken.publicKey, body.public_key);
  assert.equal(JSON.stringify(body).includes(taken.privateKey), false);
});

test("an admin with the key gives a copy to another admin, and can change it", async () => {
  const { open: vault, server } = await vaultOf();
  const rui = await newKeyPair();
  const { pair, view } = await teamKeyFor({ id: ids.ana, publicKey: ownKeys(vault).publicKey });
  const admins = [
    ...view.admins,
    { user_id: ids.rui, alias: "Rui", public_key: rui.publicKey, has_key: false },
    { user_id: ids.other, alias: "Eva", public_key: null, has_key: false },
  ];
  const app = await open(
    `${teamPath}/membros`,
    routes({
      "GET /me/vault": server,
      [`GET ${T}/key`]: { ...view, admins },
      [`POST ${T}/key/1/wraps`]: undefined,
      [`POST ${T}/key`]: new Reply(409, "key_changed", "A chave já mudou."),
    }),
  );
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Ainda não tem cofre");
  await press("Dar acesso a Rui");
  await until(() => assert.equal(app.sent(`POST ${T}/key/1/wraps`).length, 1));
  const [wrap] = app.sent(`POST ${T}/key/1/wraps`) as [Schemas["WrapBody"]];
  assert.equal(
    (
      await takeTeamKey(
        rui,
        wrap.sealed,
        { id: ids.team, version: 1, publicKey: pair.publicKey },
        ids.rui,
      )
    ).privateKey,
    pair.privateKey,
  );
  await press("Trocar a chave");
  await see("A chave já mudou.");
  const stranger = await teamKeyFor({ id: ids.ana, publicKey: rui.publicKey });
  app.server.table[`GET ${T}/key`] = { ...stranger.view, admins };
  app.server.table[`POST ${T}/key`] = undefined;
  await press("Trocar a chave");
  await until(() => assert.equal(app.sent(`POST ${T}/key`).length, 2));
  await settle();
  await press("Dar acesso a Rui");
  await see(/não abre com este cofre/);
});

test("without a copy, an admin sees who can give one", async () => {
  const { open: vault, server } = await vaultOf();
  const { view } = await teamKeyFor({ id: ids.rui, publicKey: vault.content.public_key });
  await open(
    `${teamPath}/membros`,
    routes({
      "GET /me/vault": server,
      [`GET ${T}/key`]: {
        ...view,
        own_wrap: null,
        usable: true,
        admins: [
          { user_id: ids.ana, alias: "Ana", public_key: vault.content.public_key, has_key: false },
        ],
      },
    }),
  );
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see("Sem cópia da chave");
  await open(
    `${teamPath}/membros`,
    routes({ "GET /me/vault": server, [`GET ${T}/key`]: { ...view, usable: false } }),
  );
  fill({ "Frase-passe do cofre": PHRASE });
  await press("Abrir");
  await see(/Saiu um administrador/);
});

test("the season lists races by month and by view", async () => {
  const season = [
    { race: card, terms, going: 3, mine: enrollment },
    {
      race: { ...card, id: ids.other, name: "Prova em Votação", status: "cancelled" },
      terms: { ...terms, stage: "candidate", deadline: null },
      going: 0,
      mine: { ...enrollment, status: "cancelled" },
    },
    {
      race: { ...card, id: ids.long, name: "Prova Passada", start_date: "2026-01-10" },
      terms,
      going: 1,
      mine: { ...enrollment, distance_name: "" },
    },
    {
      race: { ...card, id: ids.short, name: "Prova Esquecida" },
      terms: { ...terms, stage: "dropped" },
      going: 0,
      mine: null,
    },
  ];
  const year = Number(inDays(0).slice(0, 4));
  const asked: (string | null)[] = [];
  const seasonOf = (call: { query: URLSearchParams }) => {
    asked.push(call.query.get("year"));
    return call.query.get("year") === String(year) ? season : [];
  };
  const app = await open(
    teamPath,
    routes({ [`GET ${T}/season`]: seasonOf, "GET /me/questions": [{}] }),
  );
  const titles = () => screen.getAllByRole("heading", { level: 3 }).map((item) => item.textContent);
  assert.deepEqual(titles(), ["Trail da Serra Fictícia", "Prova em Votação"]);
  assert.ok(screen.getByText("Cancelada"));
  assert.ok(screen.getByText(/Uma equipa pediu/));
  await press("As minhas");
  assert.deepEqual(titles(), ["Trail da Serra Fictícia", "Prova Passada"]);
  // The coming races are those of this year and of the next.
  assert.deepEqual(asked, [String(year), String(year + 1)]);
  await press("Passadas");
  assert.deepEqual(titles(), ["Prova Passada"]);
  await press("Ano anterior");
  await see("Sem provas nesta lista");
  assert.equal(asked.at(-1), String(year - 1));
  assert.ok(app.place().endsWith(`ano=${year - 1}`));
  await press("Ano seguinte");
  await open(teamPath, routes({ [`GET ${T}/season`]: [] }));
  await see("Escolhe provas no calendário nacional, ou acrescenta uma que lá não esteja.");
  await open(teamPath, routes({ "GET /auth/me": me(), [`GET ${T}/season`]: [] }));
  await see(/podes votar nas que gostavas/);
});

test("a person in two teams can switch", async () => {
  const account = me();
  account.teams.push({ id: ids.other, name: "Raposas", role: "athlete" });
  const app = await open(
    `${teamPath}/membros`,
    routes({ "GET /auth/me": account, [`GET /teams/${ids.other}/season`]: [] }),
  );
  const choice = control("Equipa");
  fill({ Equipa: ids.other });
  await see("Sem provas nesta lista");
  assert.ok(choice);
  assert.equal(app.place(), `/equipas/${ids.other}`);
  assert.ok(within(screen.getByRole("navigation", { name: "Equipa" })).getByText("Época"));
});
