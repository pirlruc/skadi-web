/** Find the athletes of the team in a result list. The list itself stays in the browser. */

import type { Schemas } from "./api/client.ts";
import { parseTime } from "./format.ts";
import { fold, likeness } from "./names.ts";
import type { Table } from "./tables.ts";

type Wanted = Schemas["Wanted"];
type Outcome = Schemas["Entry"]["outcome"];

/** One line of a result list. */
export interface Line {
  name: string;
  /** The bib number, or every number of a line without columns. */
  bibs: string[];
  outcome: NonNullable<Outcome>;
  seconds: number | null;
  overall: number | null;
  gender: number | null;
  inCategory: number | null;
  category: string;
}

type Column = "name" | "bib" | "time" | "overall" | "gender" | "inCategory" | "category";

// The first name of a list that the header has wins.
const HEADERS: Readonly<Record<Column, readonly string[]>> = {
  name: ["nome", "nome do atleta", "atleta", "participante", "name", "athlete", "runner"],
  bib: ["dorsal", "n dorsal", "no dorsal", "num dorsal", "bib", "numero", "num", "peito"],
  time: [
    "tempo chip",
    "tempo liquido",
    "tempo real",
    "chip",
    "chip time",
    "net time",
    "tempo oficial",
    "tempo final",
    "tempo prova",
    "tempo",
    "time",
    "gun time",
  ],
  overall: [
    "class geral",
    "classificacao geral",
    "pos geral",
    "geral",
    "class",
    "classificacao",
    "posicao",
    "pos",
    "lugar",
    "overall",
    "rank",
    "position",
    "place",
  ],
  gender: [
    "class sexo",
    "class genero",
    "pos sexo",
    "pos genero",
    "pos gen",
    "pos m f",
    "gender rank",
    "gender position",
  ],
  inCategory: [
    "class escalao",
    "pos escalao",
    "class esc",
    "pos esc",
    "pos cat",
    "category rank",
    "category position",
  ],
  category: ["escalao", "esc", "categoria", "cat", "category", "age group"],
};

function columnsOf(row: readonly string[]): Partial<Record<Column, number>> {
  const cells = row.map(fold);
  const found = Object.entries(HEADERS).map(([column, names]) => {
    const name = names.find((item) => cells.includes(item));
    return [column, name ? cells.indexOf(name) : -1] as const;
  });
  return Object.fromEntries(found.filter(([, index]) => index >= 0));
}

const OUTCOMES: readonly [RegExp, NonNullable<Outcome>][] = [
  [/\b(dns|nao partiu|nao compareceu|faltou)\b/, "dns"],
  [/\b(dnf|dnc|abandonou|abandono|desistiu|desistencia|retirado|desclassificado|dsq|dq)\b/, "dnf"],
];

function outcomeOf(text: string): NonNullable<Outcome> {
  return OUTCOMES.find(([pattern]) => pattern.test(fold(text)))?.[1] ?? "finished";
}

function rank(text: string | undefined): number | null {
  const number = Number(/^\s*(\d{1,6})\s*(?:[.ºª°/]|$)/.exec(text ?? "")?.[1] ?? 0);
  return number || null;
}

function fromColumns(row: readonly string[], columns: Partial<Record<Column, number>>): Line {
  const cell = (column: Column) => row[columns[column] ?? -1] ?? "";
  const seconds = parseTime(cell("time"));
  return {
    name: cell("name"),
    bibs: [cell("bib")].filter(Boolean),
    outcome: seconds ? "finished" : outcomeOf(row.join(" ")),
    seconds,
    overall: rank(cell("overall")),
    gender: rank(cell("gender")),
    inCategory: rank(cell("inCategory")),
    category: cell("category"),
  };
}

const TIME = /\b\d{1,3}[:h]\d{2}(?:[:m']\d{2})?(?:[.,]\d+)?\b/g;

/** Read a line without columns: the first number is the rank, and the first time is the result. */
function fromText(row: readonly string[]): Line {
  const text = row.join(" ");
  const seconds = (text.match(TIME) ?? []).map(parseTime).find((time) => time !== null) ?? null;
  const bare = text.replaceAll(TIME, " ");
  const numbers = bare.match(/\b\d{1,6}\b/g) ?? [];
  return {
    name: bare.replaceAll(/\S*\d\S*/g, " "),
    bibs: numbers,
    outcome: seconds ? "finished" : outcomeOf(text),
    seconds,
    overall: rank(numbers[0]),
    gender: null,
    inCategory: null,
    category: "",
  };
}

/** Read a result list, with or without a header. */
export function readLines(table: Table): Line[] {
  const head = table
    .slice(0, 30)
    .findIndex((row) => columnsOf(row).name !== undefined && row.length > 1);
  const columns = columnsOf(table[head] ?? []);
  const lines = table
    .slice(head + 1)
    .map((row) => (head >= 0 ? fromColumns(row, columns) : fromText(row)));
  return lines.filter(
    (line) => line.name.trim() && (line.seconds !== null || line.outcome !== "finished"),
  );
}

/** An athlete with a line of the list. */
export interface Match {
  wanted: Wanted;
  line: Line;
  /** The bib or the whole name says so. Otherwise somebody has to look. */
  certain: boolean;
}

const POSSIBLE = 0.75;

function score(wanted: Wanted, line: Line): number {
  const names = [...wanted.names, wanted.alias];
  const name = Math.max(...names.map((item) => likeness(item, line.name)));
  const bib = Boolean(wanted.bib) && line.bibs.includes(wanted.bib ?? "");
  // Somebody else can run with the number, so a bib needs a name that fits a little.
  return bib && name >= 0.4 ? 2 : name;
}

/** Return the best line for each athlete who has one. */
export function matchLines(lines: readonly Line[], wanted: readonly Wanted[]): Match[] {
  const found = wanted.flatMap((athlete) => {
    const scores = lines.map((line) => score(athlete, line));
    const best = Math.max(0, ...scores);
    const line = lines[scores.indexOf(best)];
    // Two people with the same name leave a doubt.
    const alone = scores.filter((item) => item === best).length === 1;
    return line && best >= POSSIBLE ? [{ wanted: athlete, line, certain: best >= 1 && alone }] : [];
  });
  // One line for two athletes is a doubt for both of them.
  return found.map((match) => ({
    ...match,
    certain: match.certain && found.filter((other) => other.line === match.line).length === 1,
  }));
}

/** Count who finished. Only this number leaves the browser, not the names. */
export function finishersOf(lines: readonly Line[]): number | null {
  return lines.filter((line) => line.seconds !== null).length || null;
}
