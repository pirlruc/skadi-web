import assert from "node:assert/strict";
import { test } from "node:test";

import { readTable, tableFile } from "./files.ts";
import { fold, likeness } from "./names.ts";
import { draftProblems, pastBody, readDrafts, EMPTY_DRAFT } from "./pastRaces.ts";
import { layOut } from "./pdf.ts";
import { finishersOf, matchLines, readLines } from "./resultList.ts";
import { readCsv, writeCsv } from "./tables.ts";

const file = (content: BlobPart, name: string) => new File([content], name);

test("CSV is read with any separator, quotes, and line ends", () => {
  assert.deepEqual(readCsv('\uFEFFa;b\r\n"x;""y""\nz";2\r\n\r\n;;\n3;'), [
    ["a", "b"],
    ['x;"y"\nz', "2"],
    ["3", ""],
  ]);
  assert.deepEqual(readCsv("a,b\n1,2"), [
    ["a", "b"],
    ["1", "2"],
  ]);
  assert.deepEqual(readCsv("a\tb,c"), [["a", "b,c"]]);
});

test("CSV never holds a formula, and phone numbers stay readable", () => {
  const text = writeCsv([["=1+1", "+351900000000", "-2", "@x", 'a"b', "\tx"]]);
  assert.equal(text, '\uFEFF"\'=1+1";"+351900000000";"-2";"\'@x";"a""b";"\'\tx"\r\n');
});

test("CSV neutralises a formula after a space or a line break, and keeps numbers", () => {
  const cells = [
    " =1+1",
    "\n=2",
    "  +cmd",
    "\u00a0@x",
    " -2",
    "-2",
    "-2,5",
    "+351900000000",
    "a =b",
  ];
  const text = writeCsv([cells]);
  assert.equal(
    text,
    '\uFEFF"\' =1+1";"\'\n=2";"\'  +cmd";"\'\u00a0@x";"\' -2";"-2";"-2,5";"+351900000000";"a =b"\r\n',
  );
});

test("an XLSX file keeps every kind of cell as text, with no formula", async () => {
  const table = [["-2", "-2,5", "-0.5", "@x", "+351900000000", "=SUM(A1)", "1E3"]];
  const blob = await tableFile(table, "xlsx");
  assert.deepEqual(await readTable(new File([blob], "a.xlsx")), table);
});

test("an XLSX file comes back as it was written, without formulas", async () => {
  const table = [
    ["Nome", "Telefone"],
    ["=HYPERLINK(1)", "+351900000000"],
  ];
  const blob = await tableFile(table, "xlsx");
  assert.deepEqual(await readTable(new File([blob], "a.xlsx")), table);
  assert.equal((await tableFile([["a"]], "csv")).type, "text/csv;charset=utf-8");
});

test("JSON, old encodings, and broken files", async () => {
  assert.deepEqual(
    await readTable(file('[{"ano":2022,"prova":"A"},{"prova":"B","nota":null}]', "a.json")),
    [
      ["ano", "prova", "nota"],
      ["2022", "A", ""],
      ["", "B", ""],
    ],
  );
  assert.deepEqual(
    await readTable(file(new Uint8Array([0x4a, 0x6f, 0xe3, 0x6f, 0x3b, 0x31]), "a.csv")),
    [["João", "1"]],
  );
  await assert.rejects(readTable(file("{}", "a.json")), /não tem linhas/);
  await assert.rejects(readTable(file("nada", "a.xlsx")), /Não foi possível ler/);
});

test("PDF text becomes rows and columns", () => {
  const at = (text: string, x: number, y: number, width = 10) => ({ text, x, y, width });
  assert.deepEqual(
    layOut([
      at("Silva", 33, 99),
      at("1", 0, 100),
      at("Ana", 20, 100),
      at(" ", 60, 100),
      at("40:00", 80, 101),
      at("2", 0, 80),
    ]),
    [["1", "Ana Silva", "40:00"], ["2"]],
  );
});

test("names match without accents, in any order, and with small mistakes", () => {
  assert.equal(fold("  JOSÉ-Maria, d'Água "), "jose maria d agua");
  assert.equal(likeness("João da Silva", "SILVA Joao"), 1);
  assert.equal(likeness("João Silva", "João Pedro Silva"), 0.9);
  assert.ok(likeness("João Silva", "J. Silva") >= 0.75);
  assert.ok(likeness("Helena Marques", "Elena Marques") >= 0.75);
  assert.ok(likeness("Helena Marques", "Helana Marques") >= 0.75);
  assert.ok(likeness("Ana Silva", "Rui Silva") < 0.75);
  assert.ok(likeness("Marta Costa", "Martinho Costa") < 0.75);
  assert.equal(likeness("Ana", "Ana Silva"), 0.5);
  assert.equal(likeness("", "Ana"), 0);
});

const wanted = (alias: string, names: string[], bib: string | null = null) => ({
  user_id: alias,
  alias,
  names,
  bib,
  distance_id: null,
});

test("a result list with a header gives the athletes of the team", () => {
  const lines = readLines([
    ["Resultados oficiais"],
    ["Pos", "Dorsal", "Nome", "Escalão", "Pos Esc", "Pos Sexo", "Tempo Oficial", "Tempo Chip"],
    ["1", "10", "Rui Teste", "M40", "1", "1", "40:10", "40:05"],
    ["2", "11", "Ana E. Silva", "F35", "1.º", "1", "1:01:10", "1:01:00"],
    ["", "12", "Zé Outro", "", "", "", "DNF", ""],
    ["", "13", "Eva Falta", "", "", "", "DNS", ""],
    ["", "", "", "", "", "", "", ""],
  ]);
  assert.equal(lines.length, 4);
  assert.equal(finishersOf(lines), 2);
  const found = matchLines(lines, [
    wanted("Aninhas", ["Ana Silva"], "11"),
    wanted("Rui", ["Rui Teste"]),
    wanted("Zé", ["Zé Outra"]),
    wanted("Ninguém", []),
  ]);
  assert.deepEqual(
    found.map((item) => [item.wanted.alias, item.line.seconds, item.line.outcome, item.certain]),
    [
      ["Aninhas", 3660, "finished", true],
      ["Rui", 2405, "finished", true],
      ["Zé", null, "dnf", false],
    ],
  );
  assert.deepEqual(
    [
      found[0]!.line.overall,
      found[0]!.line.inCategory,
      found[0]!.line.gender,
      found[0]!.line.category,
    ],
    [2, 1, 1, "F35"],
  );
  assert.equal(lines[3]!.outcome, "dns");
});

test("pasted lines without columns work, and two equal names leave a doubt", () => {
  const lines = readLines([
    ["1 55 Ana Silva 00:40:10 3:50"],
    ["2 56 Ana Silva 41:10"],
    ["Página 1"],
    ["3 57 Rui Sem Tempo desistiu"],
  ]);
  assert.deepEqual(
    lines.map((line) => [line.overall, line.seconds, line.outcome]),
    [
      [1, 2410, "finished"],
      [2, 2470, "finished"],
      [3, null, "dnf"],
    ],
  );
  assert.equal(matchLines(lines, [wanted("Ana Silva", [])])[0]!.certain, false);
  assert.equal(matchLines(lines, [wanted("Ana Silva", [], "56")])[0]!.line.overall, 2);
  assert.equal(finishersOf([]), null);
});

test("past races are read with or without a header, and checked", () => {
  const [first] = readDrafts([
    ["Data", "Prova", "N.º Atletas", "Distâncias", "Nota", "Notas"],
    ["2022-05-01", "Trail A", "4", "15, 30", "4,5", "bom"],
  ]);
  assert.deepEqual(pastBody(first!), {
    year: 2022,
    name: "Trail A",
    athletes: 4,
    distances: "15, 30",
    rating: 4.5,
    notes: "bom",
  });
  const [bare] = readDrafts([["2023", "Corrida B"]]);
  assert.deepEqual(pastBody(bare!), {
    year: 2023,
    name: "Corrida B",
    athletes: 0,
    distances: "",
    rating: null,
    notes: "",
  });
  assert.deepEqual(Object.keys(draftProblems({ ...EMPTY_DRAFT, athletes: "1.5", rating: "9" })), [
    "year",
    "name",
    "athletes",
    "rating",
  ]);
  assert.deepEqual(draftProblems(first!), {});
  assert.deepEqual(readDrafts([]), []);
});
