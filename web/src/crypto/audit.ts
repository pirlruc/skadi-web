/** The log that says who asked for, got, or exported the data of an athlete. */

import { concat, prefix, utf8 } from "./bytes.ts";
import { sha256, verify } from "./primitives.ts";

/** The hash before the first entry. */
export const NO_HASH = "0".repeat(64);

/** One entry as the server signs it. */
export interface AuditEntry {
  sequence: number;
  at: string;
  athlete_id: string;
  team_id: string;
  actor_id: string | null;
  action: string;
  race_id: string;
  envelope_id: string | null;
  fields: string[];
}

/** An entry with its place in the chain. */
export interface AuditLine {
  entry: string;
  hash: string;
  signature: string;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Read an entry. */
export function readEntry(line: AuditLine): AuditEntry {
  return JSON.parse(line.entry) as AuditEntry;
}

/** The last entry that a device holds. */
interface Head {
  sequence: number;
  hash: string;
}

async function follows(head: Head, line: AuditLine, publicKey: string): Promise<boolean> {
  const digest = await sha256(concat(prefix("skadi/audit/1", head.hash), utf8(line.entry)));
  const next = readEntry(line).sequence === head.sequence + 1;
  return next && hex(digest) === line.hash && (await verify(publicKey, digest, line.signature));
}

/** Check that a page continues the chain. Return the new head, or `null` when it does not. */
export async function continues(
  head: Head,
  lines: AuditLine[],
  publicKey: string,
): Promise<Head | null> {
  let last = head;
  for (const line of lines) {
    if (!(await follows(last, line, publicKey))) {
      return null;
    }
    last = { sequence: last.sequence + 1, hash: line.hash };
  }
  return last;
}
