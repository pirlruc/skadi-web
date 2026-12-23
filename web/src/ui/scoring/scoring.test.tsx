import assert from "node:assert/strict";
import test from "node:test";
import { fireEvent, screen, within } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { control, fill, open, press, see, settle, type Routes } from "../../test/app.tsx";
import { cards, ids, inDays, me, ranking, scoring, teamPath } from "../../test/data.ts";

const T = `/teams/${ids.team}`;
const routes = (change: Routes = {}): Routes => ({
  "GET /auth/me": me("admin"),
  [`GET ${T}/races`]: cards,
  [`GET ${T}/ranking`]: ranking,
  [`GET ${T}/votes`]: [],
  "GET /scoring/presets": [
    scoring,
    { ...scoring, preset: "road", criteria: [scoring.criteria[4]!] },
  ],
  [`PUT ${T}/scoring`]: scoring,
  ...change,
});
const titles = () => screen.getAllByRole("heading", { level: 3 }).map((item) => item.textContent);

test("other weights change the order at once, and can be saved", async () => {
  const app = await open(`${teamPath}/descobrir`, routes());
  assert.deepEqual(titles(), ["Trail da Serra Fictícia", "Corrida do Rio Inventado"]);
  assert.ok(screen.getByText(/Perto de outra prova/));
  assert.ok(screen.getByText("(sem dados)"));
  fireEvent.change(control("Proximidade"), { target: { value: "0" } });
  await settle();
  assert.deepEqual(titles(), ["Corrida do Rio Inventado", "Trail da Serra Fictícia"]);
  await press("Repor");
  assert.equal(titles()[0], "Trail da Serra Fictícia");
  fireEvent.change(control("Proximidade"), { target: { value: "60" } });
  await press("Guardar pesos");
  const [sent] = app.sent(`PUT ${T}/scoring`) as [Schemas["Scoring"]];
  assert.deepEqual(
    sent.criteria.map((rule) => rule.weight),
    [60, 20, 10, 0, 40],
  );
});

test("filters and the order are in the address, and an address restores them", async () => {
  const app = await open(`${teamPath}/descobrir`, routes());
  fill({ Procurar: "rio", "Ordenar por": "near" });
  await settle();
  assert.match(app.place(), /q=rio/);
  assert.match(app.place(), /ordem=near/);
  await open(`${teamPath}/descobrir?q=rio&mes=lixo&perto=-5`, routes());
  assert.equal(control("Procurar").value, "rio");

  assert.deepEqual(titles(), ["Corrida do Rio Inventado"]);
});

test("filters narrow the list", async () => {
  await open(`${teamPath}/descobrir`, routes());
  const month = inDays(75).slice(0, 7);
  for (const change of [
    { Procurar: "rio  inventado PORTO" },
    { Tipo: "road" },
    { Distrito: "Porto" },
    { Mês: month },
  ] as Record<string, string>[]) {
    fill(change);
    await settle();
    assert.deepEqual(titles(), ["Corrida do Rio Inventado"]);
    fill(Object.fromEntries(Object.keys(change).map((name) => [name, ""])));
  }
  fill({ "Distância à base": "30" });
  await settle();
  assert.deepEqual(titles(), ["Trail da Serra Fictícia"]);
  fill({ "Distância à base": "0", "Ordenar por": "near" });
  await settle();
  assert.equal(titles()[0], "Trail da Serra Fictícia");
  fill({ Procurar: "nada disto" });
  await see("Nenhuma prova com estes filtros");
});

test("a long list opens in parts, by date for athletes", async () => {
  const many = Array.from({ length: 25 }, (_, index) => ({
    ...cards[0]!,
    id: `00000000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`,
    name: `Prova ${index}`,
  }));
  await open(
    `${teamPath}/descobrir`,
    routes({
      "GET /auth/me": me(),
      [`GET ${T}/races`]: many,
      [`GET ${T}/ranking`]: { ...ranking, items: [] },
    }),
  );
  assert.equal(titles().length, 20);
  await press("Mostrar mais");
  assert.equal(titles().length, 25);
  assert.equal(screen.queryByText("E se…?"), null);
});

const card = (name: RegExp) => screen.getByText(name, { selector: "summary" }).closest("details")!;

test("every rule can be changed", async () => {
  const app = await open(`${teamPath}/pontuacao`, routes());
  const near = card(/^Proximidade/);
  fireEvent.change(within(near).getAllByLabelText("Até (km)")[0]!, { target: { value: "40" } });
  fireEvent.change(within(near).getAllByLabelText("Pontuação (%)")[1]!, {
    target: { value: "60" },
  });
  await press("Acrescentar escalão", near);
  await press("Tirar o escalão 3", near);
  fill(
    {
      "Nome do critério": "Perto de casa",
      "Peso (0 desliga)": "35",
      "Para lá do último escalão (%)": "5",
    },
    near,
  );
  const fame = card(/^Reputação/);
  fill({ "ATRP (%)": "0", "UTMB Index (%)": "80" }, fame);
  const variety = card(/^Variedade/);
  fill({ "Trail curto": false, Ultra: true, "Com 1 (%)": "10" }, variety);
  const own = card(/^Verão/);
  fill({ Porto: true, Trail: true, Jul: false }, own);
  fireEvent.blur(control("Palavras no nome", own), { target: { value: "serra, , monte " } });
  await press("Tirar este critério", card(/^Preço/));
  await press("Acrescentar critério");
  fill({
    "Mostrar a pontuação em 100": false,
    "Dias entre provas": "3",
    "Pontos a tirar se forem mais próximas": "5",
    "Nota quando faltam dados": "20",
  });
  await press("Guardar pontuação");
  await see("Pontuação guardada.");
  const [sent] = app.sent(`PUT ${T}/scoring`) as [Schemas["Scoring"]];
  assert.deepEqual(sent, {
    preset: "own",
    normalize: false,
    clash_days: 3,
    clash_penalty: 5,
    unknown: 0.2,
    criteria: [
      {
        ...scoring.criteria[0],
        label: "Perto de casa",
        weight: 35,
        beyond: 0.05,
        brackets: [
          { km: 40, score: 1 },
          { km: 100, score: 0.6 },
        ],
      },
      { ...scoring.criteria[1], points: { UTMB_Index: 0.8 } },
      { ...scoring.criteria[2], groups: ["trail_long", "ultra"], steps: [0.1, 0.5, 1] },
      {
        ...scoring.criteria[3],
        districts: ["Lisboa", "Porto"],
        event_types: ["trail"],
        months: [],
        words: ["serra", "monte"],
      },
      { kind: "custom", id: "custom-2", label: "Critério próprio", weight: 5 },
    ],
  });
});

test("a preset replaces the rules, and distance can count smoothly", async () => {
  await open(`${teamPath}/pontuacao`, routes());
  fill({ "Como contar": "decay" });
  assert.equal(screen.queryByText("Acrescentar escalão"), null);
  await press("Estrada");
  await see("Agora: Estrada. Escolher outro substitui todas as regras.");
  await see("Os pesos somam 40.");
});
