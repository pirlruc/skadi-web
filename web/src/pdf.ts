/** Read the text of a PDF as lines and columns. */

import type { Table } from "./tables.ts";

/** A piece of text with its place on the page. */
interface Piece {
  text: string;
  x: number;
  y: number;
  width: number;
}

const SAME_LINE = 3;
const COLUMN_GAP = 6;

function cellsOf(line: Piece[]): string[] {
  const cells: { text: string; end: number }[] = [];
  for (const piece of line.sort((a, b) => a.x - b.x)) {
    const last = cells.at(-1);
    const gap = last ? piece.x - last.end : Number.POSITIVE_INFINITY;
    if (last && gap < COLUMN_GAP) {
      last.text += (gap > 1 ? " " : "") + piece.text;
      last.end = piece.x + piece.width;
    } else {
      cells.push({ text: piece.text, end: piece.x + piece.width });
    }
  }
  return cells.map((cell) => cell.text.trim());
}

/** Put the pieces of one page into rows, from the top. */
export function layOut(pieces: readonly Piece[]): Table {
  const lines: Piece[][] = [];
  const visible = pieces.filter((piece) => piece.text.trim());
  for (const piece of [...visible].sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);
    if (line && line[0]!.y - piece.y < SAME_LINE) {
      line.push(piece);
    } else {
      lines.push([piece]);
    }
  }
  return lines.map(cellsOf);
}

const MAX_PAGES = 200;

/** Read the pages, up to a limit. */
export async function readPdf(data: ArrayBuffer): Promise<Table> {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const task = getDocument({
    data: new Uint8Array(data),
    // pdf.js 6 has no code path that compiles a font program (the option isEvalSupported is gone).
    maxImageSize: 1_000_000,
  });
  try {
    const document = await task.promise;
    const table: Table = [];
    for (let number = 1; number <= Math.min(document.numPages, MAX_PAGES); number += 1) {
      const { items } = await (await document.getPage(number)).getTextContent();
      const pieces = items.flatMap((item) =>
        "str" in item
          ? [
              {
                text: item.str,
                x: Number(item.transform[4]),
                y: Number(item.transform[5]),
                width: item.width,
              },
            ]
          : [],
      );
      table.push(...layOut(pieces));
    }
    return table;
  } finally {
    await task.destroy();
  }
}
