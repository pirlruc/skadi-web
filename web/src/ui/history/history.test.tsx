import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { control, fill, open, press, Reply, section, see } from "../../test/app.tsx";
import { ids, me, teamPath } from "../../test/data.ts";

const H = `/teams/${ids.team}/history`;
const past: Schemas["PastRaceView"] = {
  id: ids.race,
  year: 2024,
  name: "Trail da Serra",
  athletes: 6,
  distances: "15, 30",
  rating: 4.5,
  notes: "Voltar",
  series_key: "trail-da-serra",
  settled: true,
  suggestions: [],
};
const open2: Schemas["PastRaceView"] = {
  ...past,
  id: ids.other,
  year: 2022,
  name: "Trail Serra",
  athletes: 1,
  rating: null,
  notes: "",
  series_key: null,
  settled: false,
  suggestions: [
    { series_key: "trail-da-serra", name: "Trail da Serra", municipality: "Sintra", likeness: 0.7 },
    { series_key: "x", name: "Outra", municipality: "", likeness: 0.5 },
  ],
};
const routes = { "GET /auth/me": me("admin"), [`GET ${H}`]: [past, open2] };
const PAGE = `${teamPath}/historico`;

test("the races of five years are imported from CSV after corrections", async () => {
  const app = await open(PAGE, { ...routes, [`POST ${H}`]: undefined });
  await press("Ler tabela");
  await see("Escolhe um ficheiro ou cola uma tabela.");
  const years = [2022, 2023, 2024, 2025, 2026];
  const csv = `Ano;Prova;Atletas;Distâncias;Avaliação;Notas\n${years.map((year) => `${year};Trail ${year};4;15, 30;4,5;bom`).join("\n")}\n20;;x;;9;\n`;
  fill({ Ficheiro: new File([csv], "historico.csv") });
  await press("Ler tabela");
  await see("1 linha precisa de correção.");
  assert.equal(
    screen.getByRole<HTMLButtonElement>("button", { name: "Importar 6 provas" }).disabled,
    true,
  );
  assert.equal(control("Ano, linha 6").getAttribute("aria-invalid"), "true");
  fill({
    "Ano, linha 6": "2025",
    "Prova, linha 6": "Corrida Nova",
    "Atletas, linha 6": "2",
    "Avaliação, linha 6": "",
  });
  await press("Acrescentar linha");
  await press("Apagar linha 7");
  await press("Importar 6 provas");
  await see("Importação concluída.");
  const [{ rows }] = app.sent(`POST ${H}`) as [Schemas["Import"]];
  assert.deepEqual(
    rows.map((row) => row.year),
    [...years, 2025],
  );
  assert.deepEqual(rows[0], {
    year: 2022,
    name: "Trail 2022",
    athletes: 4,
    distances: "15, 30",
    rating: 4.5,
    notes: "bom",
  });
});

test("races can be pasted or written by hand, and an error keeps the lines", async () => {
  await open(PAGE, { ...routes, [`POST ${H}`]: new Reply(422, "bad", "Não serve.") });
  fill({ "Ou cola aqui a tabela": "2023\tCorrida B" });
  await press("Ler tabela");
  await press("Importar 1 prova");
  await see("Não serve.");
  assert.equal(control("Prova, linha 1").value, "Corrida B");
  await press("Desistir");
  await press("Escrever à mão");
  await see("1 linha precisa de correção.");
});

test("a doubtful name waits for an answer, and a race can be deleted", async () => {
  const answer = `PUT ${H}/${ids.other}/series`;
  const app = await open(PAGE, {
    ...routes,
    [answer]: undefined,
    [`DELETE ${H}/${ids.race}`]: undefined,
  });
  await press("Trail da Serra, Sintra", section("Que prova é esta?"));
  await press("Nenhuma destas");
  assert.deepEqual(app.sent(answer), [{ series_key: "trail-da-serra" }, { series_key: null }]);
  assert.ok(screen.getByText("6 atletas · 15, 30 · 4,5 em 5 · Voltar"));
  assert.ok(screen.getByText("1 atleta · 15, 30"));
  await press("Apagar Trail da Serra de 2024");
  assert.equal(app.sent(`DELETE ${H}/${ids.race}`).length, 1);
  await open(PAGE, { ...routes, [`GET ${H}`]: [] });
  await see("Ainda não há provas de anos anteriores");
});
