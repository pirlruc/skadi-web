/** Read and write files in the browser. Nothing here sends anything. */

import { readCsv, writeCsv, type Table } from "./tables.ts";

const DAY = 86_400_000;
/** What a person can bring: a file of a few megabytes, a few thousand lines, and a bounded unpacked size. */
export const LIMITS = { bytes: 8_000_000, rows: 20_000, unpacked: 60_000_000 } as const;
// Spreadsheets count time from this day.
const EPOCH = Date.UTC(1899, 11, 30);

function cellText(value: unknown): string {
  if (!(value instanceof Date)) {
    return value === null || value === undefined ? "" : String(value).trim();
  }
  const since = value.getTime() - EPOCH;
  if (since >= 10 * DAY) {
    return value.toISOString().slice(0, 10);
  }
  const seconds = Math.round(since / 1000);
  const two = (part: number) => String(part).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

/**
 * Add up the unpacked sizes that the central directory of a ZIP file declares, so that a file that
 * unpacks to gigabytes is refused before anything unpacks it. A directory that cannot be read counts as too big.
 */
export function unpackedSize(zip: ArrayBuffer): number {
  const view = new DataView(zip);
  const end = Math.max(0, zip.byteLength - 22 - 65_535);
  let at = zip.byteLength - 22;
  while (at >= end && view.getUint32(at, true) !== 0x06054b50) {
    at -= 1;
  }
  if (at < end) {
    return Number.POSITIVE_INFINITY;
  }
  let total = 0;
  let entry = view.getUint32(at + 16, true);
  for (let count = view.getUint16(at + 10, true); count > 0; count -= 1) {
    if (entry + 46 > zip.byteLength || view.getUint32(entry, true) !== 0x02014b50) {
      return Number.POSITIVE_INFINITY;
    }
    total += view.getUint32(entry + 24, true);
    entry +=
      46 +
      view.getUint16(entry + 28, true) +
      view.getUint16(entry + 30, true) +
      view.getUint16(entry + 32, true);
  }
  return total;
}

async function readXlsx(file: Blob): Promise<Table> {
  const { readSheet } = await import("read-excel-file/universal-single-thread");
  const bytes = await file.arrayBuffer();
  if (unpackedSize(bytes) > LIMITS.unpacked) {
    throw new Error("unpacks to too much");
  }
  const rows = await readSheet(bytes);
  return rows.map((row) => row.map(cellText));
}

/** Turn a list of objects into a table with a header. */
function readJson(text: string): Table {
  const parsed: unknown = JSON.parse(text);
  const items = (Array.isArray(parsed) ? parsed : []).filter(
    (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
  );
  const keys = [...new Set(items.flatMap((item) => Object.keys(item)))];
  return items.length > 0
    ? [keys, ...items.map((item) => keys.map((key) => cellText(item[key])))]
    : [];
}

/** Read text as UTF-8, or as the older encoding that spreadsheets still write. */
async function readText(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const READERS: Readonly<Record<string, (file: Blob) => Promise<Table>>> = {
  xlsx: readXlsx,
  json: async (file) => readJson(await readText(file)),
  pdf: async (file) => (await import("./pdf.ts")).readPdf(await file.arrayBuffer()),
};

/** Read a table from a CSV, XLSX, JSON, or PDF file. */
export async function readTable(file: File): Promise<Table> {
  if (file.size > LIMITS.bytes) {
    throw new Error("Este ficheiro é demasiado grande. O limite são 8 MB.");
  }
  const kind = file.name.split(".").at(-1)?.toLowerCase() ?? "";
  const read = READERS[kind] ?? (async (blob: Blob) => readCsv(await readText(blob)));
  const table = await read(file).catch(() => {
    throw new Error(
      "Não foi possível ler este ficheiro. Confirma o formato, ou copia a tabela e cola-a.",
    );
  });
  if (table.length === 0) {
    throw new Error("Este ficheiro não tem linhas com dados.");
  }
  if (table.length > LIMITS.rows) {
    throw new Error("Este ficheiro tem demasiadas linhas. O limite são 20 000.");
  }
  return table;
}

/** Write a table as a file. Every XLSX cell is text, so a spreadsheet never runs one as a formula. */
export async function tableFile(table: Table, kind: "csv" | "xlsx"): Promise<Blob> {
  if (kind === "csv") {
    return new Blob([writeCsv(table)], { type: "text/csv;charset=utf-8" });
  }
  const { default: writeXlsx } = await import("write-excel-file/universal-single-thread");
  return writeXlsx(table.map((row) => row.map((value) => ({ value, type: String })))).toBlob();
}
