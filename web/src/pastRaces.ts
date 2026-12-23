/** Read the table of past races that a team kept in a spreadsheet. */

import type { Schemas } from "./api/client.ts";
import { fold } from "./names.ts";
import type { Table } from "./tables.ts";

const COLUMNS = ["year", "name", "athletes", "distances", "rating", "notes"] as const;
export type PastColumn = (typeof COLUMNS)[number];

/** A line while somebody edits it. Every value is text. */
export type Draft = Record<PastColumn, string>;

export const PAST_LABELS: Readonly<Record<PastColumn, string>> = {
  year: "Ano",
  name: "Prova",
  athletes: "Atletas",
  distances: "Distâncias",
  rating: "Avaliação",
  notes: "Notas",
};

export const EMPTY_DRAFT: Draft = {
  year: "",
  name: "",
  athletes: "",
  distances: "",
  rating: "",
  notes: "",
};

const HEADERS: Readonly<Record<PastColumn, RegExp>> = {
  year: /^(ano|year|epoca|data|date)\b/,
  name: /^(prova|nome|evento|corrida|race|name|event)\b/,
  athletes:
    /^(atletas|participantes|inscritos|athletes|participants|n atletas|num atletas|numero)\b/,
  distances: /^(distancia|distancias|distance|distances|km)\b/,
  rating: /^(avaliacao|nota|classificacao|rating|score|estrelas)$/,
  notes: /^(notas|observacoes|comentarios|comentario|notes|comments|obs)\b/,
};

function columnsOf(row: readonly string[]): number[] {
  const cells = row.map(fold);
  return COLUMNS.map((column) => cells.findIndex((cell) => HEADERS[column].test(cell)));
}

function draftOf(row: readonly string[], places: readonly number[]): Draft {
  const entries = COLUMNS.map((column, index) => [column, row[places[index] ?? -1] ?? ""] as const);
  const draft = Object.fromEntries(entries) as Draft;
  return { ...draft, year: /\b(20\d{2})\b/.exec(draft.year)?.[1] ?? draft.year };
}

/** Read the lines. Without a header, the columns are in the order of the labels. */
export function readDrafts(table: Table): Draft[] {
  const found = columnsOf(table[0] ?? []);
  const header = found[1] !== -1 && found.some((place, index) => index !== 1 && place >= 0);
  const places = header ? found : COLUMNS.map((_, index) => index);
  return table.slice(header ? 1 : 0).map((row) => draftOf(row, places));
}

function inRange(text: string, low: number, high: number, whole = true): boolean {
  const number = Number(text.replace(",", "."));
  return text !== "" && number >= low && number <= high && (!whole || Number.isInteger(number));
}

/** Say what is wrong with a line, by column. */
export function draftProblems(draft: Draft): Partial<Record<PastColumn, string>> {
  const checks: [PastColumn, boolean, string][] = [
    ["year", inRange(draft.year, 2000, 2100), "Ano com quatro algarismos."],
    ["name", draft.name !== "" && draft.name.length <= 120, "Escreve o nome, até 120 letras."],
    ["athletes", inRange(draft.athletes || "0", 0, 1000), "Número de 0 a 1000."],
    ["rating", !draft.rating || inRange(draft.rating, 1, 5, false), "De 1 a 5."],
  ];
  return Object.fromEntries(
    checks.filter(([, good]) => !good).map(([column, , text]) => [column, text]),
  );
}

/** Turn a checked line into what the API reads. */
export function pastBody(draft: Draft): Schemas["PastRaceBody"] {
  return {
    year: Number(draft.year),
    name: draft.name,
    athletes: Number(draft.athletes || 0),
    distances: draft.distances.slice(0, 200),
    rating: draft.rating ? Number(draft.rating.replace(",", ".")) : null,
    notes: draft.notes.slice(0, 1000),
  };
}
