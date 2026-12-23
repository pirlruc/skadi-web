import assert from "node:assert/strict";
import test from "node:test";
import { screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { fill, open, press, section, see, settle } from "../../test/app.tsx";
import { ids, me, teamPath } from "../../test/data.ts";

const PAGE = `${teamPath}/estatisticas`;
const NAME = `GET /teams/${ids.team}/statistics`;
const ana: Schemas["AthleteTotals"] = {
  user_id: ids.ana,
  alias: "Ana",
  finished: 3,
  km: 45,
  gain_m: 1800,
  seconds: 16200,
  road_pace: 280,
  overall_podiums: 0,
  gender_podiums: 1,
  category_podiums: 2,
  dnf_rate: 0,
};
const rui: Schemas["AthleteTotals"] = {
  ...ana,
  user_id: ids.rui,
  alias: "Rui",
  km: 60,
  gain_m: 600,
  finished: 2,
  road_pace: null,
  category_podiums: 0,
  gender_podiums: 0,
  dnf_rate: 0.333,
};
const best: Schemas["Best"] = {
  user_id: ids.ana,
  alias: "Ana",
  distance: "10K",
  seconds: 2700,
  race_id: ids.race,
  race_name: "Corrida do Rio",
  day: "2026-03-01",
};
const data: Schemas["Statistics"] = {
  athletes: [rui, ana],
  bests: [best, { ...best, user_id: ids.rui, alias: "Rui", seconds: 2800 }],
  years: [
    { year: 2025, races: 1, starts: 2, team_cents: 1000 },
    { year: 2026, races: 4, starts: 9, team_cents: null },
  ],
};

test("the dashboard shows totals, leaders, bests, a duel, and the years", async () => {
  const app = await open(PAGE, { [NAME]: data });
  assert.ok(screen.getByText("105 km"));
  const leaders = section("Por atleta");
  const order = () =>
    within(leaders)
      .getAllByRole("rowheader")
      .map((item) => item.textContent);
  assert.deepEqual(order(), ["Rui", "Ana"]);
  for (const measure of ["Desnível", "Chegadas", "Pódios"]) {
    await press(measure, leaders);
    assert.match(app.place(), /medida=/);
    assert.deepEqual(order(), ["Ana", "Rui"]);
  }
  assert.ok(within(section("Melhores marcas em estrada")).getByText("0:45:00"));
  const years = section("Ano a ano");
  assert.ok(within(years).getByText("4 provas"));
  assert.ok(within(years).getByRole("table", { name: "Gasto da equipa" }));
  fill({ Período: "2026" });
  await settle();
  assert.equal(app.server.calls.at(-1)!.query.get("year"), "2026");
  assert.match(app.place(), /ano=2026/);
  fill({ Período: "sempre" });
  await settle();
  assert.equal(app.place(), PAGE);
});

test("two athletes are compared, and a low time wins", async () => {
  await open(PAGE, { [NAME]: data });
  const duel = section("Frente a frente");
  const row = (name: string) =>
    within(duel).getByRole("rowheader", { name }).closest("tr")!.textContent;
  assert.equal(row("Quilómetros"), "Quilómetros✓ 60 km (melhor)45 km");
  assert.equal(row("10 km"), "10 km0:46:40✓ 0:45:00 (melhor)");
  assert.equal(row("Desistências"), "Desistências33,3 %✓ 0 % (melhor)");
  assert.equal(row("Ritmo médio em estrada"), "Ritmo médio em estrada—4:40 /km");
  fill({ Atleta: ids.ana }, duel);
  fill({ Contra: ids.rui }, duel);
  assert.equal(row("Quilómetros"), "Quilómetros45 km✓ 60 km (melhor)");
});

test("a new team, and a year without results", async () => {
  await open(PAGE, { [NAME]: { athletes: [], bests: [], years: [] } });
  await see("Ainda não há números");
  await open(PAGE, {
    "GET /auth/me": me(),
    [NAME]: {
      athletes: [],
      bests: [],
      years: [{ year: 2026, races: 0, starts: 0, team_cents: null }],
    },
  });
  await see("Sem resultados neste período.");
  assert.equal(screen.queryByText("Gasto da equipa"), null);
  await open(PAGE, { [NAME]: { athletes: [{ ...ana, km: 0 }], bests: [], years: [] } });
  assert.equal(screen.queryByText("Frente a frente"), null);
});
