/** Tables as text: CSV in and out. */

export type Table = string[][];

const SEPARATORS = ["\t", ";", ","] as const;

/** Choose the separator that the first lines use most. Text between quotes does not count. */
function separatorOf(text: string): string {
  const head = text
    .split("\n", 10)
    .join("\n")
    .replaceAll(/"(?:[^"]|"")*"/g, "");
  const counted = SEPARATORS.map((mark) => ({ mark, count: head.split(mark).length }));
  return counted.reduce((best, item) => (item.count > best.count ? item : best)).mark;
}

/** One literal expression for each separator, so no pattern is built from text. */
const CELLS: Record<string, RegExp> = {
  "\t": /(?:"((?:[^"]|"")*)"|([^\t\r\n]*))(\t|\r?\n|$)/g,
  ";": /(?:"((?:[^"]|"")*)"|([^;\r\n]*))(;|\r?\n|$)/g,
  ",": /(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r?\n|$)/g,
};

/** Read CSV with commas, semicolons, or tabs. Empty lines are left out. */
export function readCsv(text: string): Table {
  const mark = separatorOf(text);
  const cell = CELLS[mark];
  const table: Table = [];
  let row: string[] = [];
  const source = text.replace(/^\uFEFF/, "");
  for (const [all, quoted, plain, end] of source.matchAll(cell)) {
    if (!all && row.length === 0) {
      continue;
    }
    // What a person typed between quotes is kept as it is. Only loose text is trimmed.
    row.push(quoted === undefined ? (plain ?? "").trim() : quoted.replaceAll('""', '"'));
    if (end !== mark) {
      table.push(row);
      row = [];
    }
  }
  return table.filter((cells) => cells.some(Boolean));
}

const NUMBER = /^[+-]?\d+(?:[.,]\d+)?$/;
const FORMULA_START = /^[=+\-@]/;
const CONTROL_START = /^[\t\r\n]/;

/**
 * Keep a spreadsheet from running a value as a formula, also after spaces or a line break that it
 * skips. Plain numbers stay as they are.
 */
function harmless(value: string): string {
  const risky = CONTROL_START.test(value) || FORMULA_START.test(value.trimStart());
  return risky && !NUMBER.test(value) ? `'${value}` : value;
}

/** Write CSV that a Portuguese spreadsheet opens as a table. */
export function writeCsv(table: Table): string {
  const line = (row: string[]) =>
    row.map((value) => `"${harmless(value).replaceAll('"', '""')}"`).join(";");
  return `\uFEFF${table.map(line).join("\r\n")}\r\n`;
}
