import assert from "node:assert/strict";
import test from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { fill, open, press, section, see, type Routes } from "../../test/app.tsx";
import { ids, me, race, teamPath } from "../../test/data.ts";

const T = `/teams/${ids.team}`;
const R = `${T}/races/${ids.race}/results`;
const PAGE = `${teamPath}/provas/${ids.race}/resultados`;
const past: Schemas["RaceView"] = { ...race, facts: { ...race.facts, start_date: "2026-05-02" } };

const result: Schemas["ResultView"] = {
  id: ids.enrollment,
  race_id: ids.race,
  user_id: ids.ana,
  alias: "Ana",
  distance_name: "Curto",
  distance_km: 15,
  elevation_gain_m: 600,
  outcome: "finished",
  seconds: 5400,
  overall_rank: 12,
  gender_rank: 3,
  category_rank: 1,
  category: "F35",
  finishers: 200,
  confirmed: true,
};
const rui: Schemas["ResultView"] = {
  ...result,
  id: ids.other,
  user_id: ids.rui,
  alias: "Rui",
  outcome: "dnf",
  seconds: null,
  overall_rank: null,
  gender_rank: null,
  category_rank: null,
  confirmed: false,
};
const wanted: Schemas["Wanted"][] = [
  { user_id: ids.ana, alias: "Ana", names: ["Ana Silva"], bib: "11", distance_id: ids.short },
  { user_id: ids.rui, alias: "Rui", names: ["Rui Costa"], bib: null, distance_id: null },
  { user_id: ids.other, alias: "Eva", names: ["Eva Pires"], bib: null, distance_id: ids.long },
];

const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": me("admin"),
  [`GET ${T}/races/${ids.race}`]: past,
  [`GET ${R}`]: [],
  [`GET ${T}/season/${ids.race}/wanted`]: wanted,
  [`POST ${R}`]: undefined,
  ...change,
});

test("results are listed, confirmed, and deleted", async () => {
  const app = await open(
    PAGE,
    routes({
      [`GET ${R}`]: [result, rui],
      [`POST ${T}/results/${ids.other}/confirm`]: undefined,
      [`DELETE ${T}/results/${ids.other}`]: undefined,
      [`DELETE ${T}/results/${ids.enrollment}`]: undefined,
    }),
  );
  await see("Curto · 15 km · 12.º de 200 · 3.º do género · 1.º em F35");
  assert.ok(screen.getByText("1:30:00"));
  assert.ok(screen.getByText("6:00 /km"));
  assert.ok(within(section("Por confirmar")).getByText("Desistiu"));
  await press("Confirmar o resultado de Rui");
  await press("Apagar o resultado de Rui");
  await press("Apagar o resultado de Ana");
  assert.deepEqual(
    app.server.calls
      .filter((call) => /results\/0/.test(call.name))
      .map((call) => call.name.split(" ")[0]),
    ["POST", "DELETE", "DELETE"],
  );
});

test("an athlete writes down the own result", async () => {
  const save = `PUT ${R}/me`;
  const plain = { ...result, category: "", finishers: null };
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": me(),
      [`GET ${R}`]: [plain, { ...rui, confirmed: true }],
      [save]: result,
    }),
  );
  await see(/12\.º da geral · 3\.º do género · 1\.º do escalão/);
  assert.equal(screen.queryByText("Importar resultados"), null);
  const box = section("Corrigir o meu resultado");
  fill({ Tempo: "45" }, box);
  await press("Guardar resultado", box);
  await see("Escreve o tempo como 1:23:45 ou 45:10.");
  fill({ Distância: ids.long, Tempo: "3:10:05", "Lugar na geral": "40" }, box);
  await press("Guardar resultado", box);
  fill({ "Como correu": "dnf" }, box);
  await press("Guardar resultado", box);
  const sent = app.sent(save) as Schemas["Entry"][];
  assert.deepEqual(sent[0], {
    distance_name: "Longo",
    distance_km: 30,
    elevation_gain_m: 1500,
    outcome: "finished",
    seconds: 11405,
    overall_rank: 40,
    gender_rank: 3,
    category_rank: 1,
    category: "",
    finishers: null,
  });
  assert.deepEqual(
    [sent[1]!.outcome, sent[1]!.seconds, sent[1]!.overall_rank],
    ["dnf", null, null],
  );
});

test("a race without distances asks for the length", async () => {
  const save = `PUT ${R}/me`;
  const app = await open(
    PAGE,
    routes({
      "GET /auth/me": me(),
      [`GET ${T}/races/${ids.race}`]: { ...past, facts: { ...past.facts, distances: [] } },
      [save]: result,
    }),
  );
  await see("Ainda não há resultados");
  fill({ "Distância (km)": "10.5", Tempo: "50:00" });
  await press("Guardar resultado");
  const [sent] = app.sent(save) as [Schemas["Entry"]];
  assert.deepEqual([sent.distance_km, sent.elevation_gain_m, sent.seconds], [10.5, null, 3000]);
});

const LIST = `Pos;Dorsal;Nome;Escalão;Tempo
1;9;Pessoa De Fora;M40;1:00:00
2;11;Ana Silva;F35;1:10:00
3;12;Rui Kosta;M40;1:15:00
4;13;Outra Pessoa;F40;1:20:00`;

test("only the rows of the team leave the browser, and a doubt goes to the athlete", async () => {
  const app = await open(PAGE, routes());
  const box = section("Importar resultados");
  fill({ Ficheiro: new File([LIST], "r.csv") }, box);
  await press("Ler tabela", box);
  await see("A lista tem 4 linhas com resultado.");
  assert.ok(screen.getByText(/Não encontrei: Eva/));
  const doubt = within(box).getByRole("listitem", { name: "Rui" });
  fill({ "Tenho a certeza": true }, doubt);
  fill({ "Tenho a certeza": false }, doubt);
  fill({ "Distância (km)": "15" }, box);
  await press("Guardar resultados", box);
  await see(/Resultados guardados/);
  const [sent] = app.sent(`POST ${R}`) as [Schemas["Batch"]];
  assert.deepEqual(
    sent.rows.map((row) => [
      row.user_id,
      row.seconds,
      row.finishers,
      row.confirmed,
      row.distance_name,
      row.overall_rank,
    ]),
    [
      [ids.ana, 4200, 4, true, "Curto", 2],
      [ids.rui, 4500, 4, false, "", 3],
    ],
  );
  assert.equal(JSON.stringify(app.server.calls.map((call) => call.body)).includes("Pessoa"), false);
});

test("an admin can settle a doubt, leave a row out, and choose the distance", async () => {
  const app = await open(PAGE, routes());
  const box = section("Importar resultados");
  fill({ "Ou cola aqui a tabela": LIST }, box);
  await press("Ler tabela", box);
  fill({ "Esta lista é de": ids.long }, box);
  fill({ "Guardar este resultado": false }, within(box).getByRole("listitem", { name: "Ana" }));
  await press("Guardar resultados", box);
  await press("Ler tabela", box).catch(() => undefined);
  const [first] = app.sent(`POST ${R}`) as [Schemas["Batch"]];
  assert.deepEqual(
    first.rows.map((row) => [row.user_id, row.distance_name]),
    [[ids.rui, "Longo"]],
  );
  fill({ "Ou cola aqui a tabela": LIST }, box);
  await press("Ler tabela", box);
  fill({ "Esta lista é de": ids.long }, box);
  for (const alias of ["Ana", "Rui"]) {
    fill({ "Guardar este resultado": false }, within(box).getByRole("listitem", { name: alias }));
  }
  await press("Guardar resultados", box);
  assert.equal(app.sent(`POST ${R}`).length, 1);
  const line = within(box).getByRole("listitem", { name: "Rui" });
  fill({ "Guardar este resultado": true }, line);
  fill({ "Tenho a certeza": true }, line);
  await press("Guardar resultados", box);
  assert.equal((app.sent(`POST ${R}`)[1] as Schemas["Batch"]).rows[0]!.confirmed, true);
});

test("a list can be read again, and a race with nobody or in the future says so", async () => {
  const one = { ...past, facts: { ...past.facts, distances: [past.facts.distances![0]!] } };
  await open(PAGE, routes({ [`GET ${T}/races/${ids.race}`]: one }));
  fill({ "Ou cola aqui a tabela": "3 Rui Costa desistiu" });
  await press("Ler tabela");
  await see(/A lista tem 1 linha com resultado/);
  await see(/Desistiu/);
  await press("Ler outra lista");
  assert.ok(screen.getByText("Ler tabela"));
  await open(PAGE, routes({ [`GET ${T}/season/${ids.race}/wanted`]: [] }));
  await see("Ninguém da equipa está inscrito nesta prova.");
  await open(PAGE, routes({ [`GET ${T}/races/${ids.race}`]: race }));
  await see("A prova ainda não aconteceu");
});
