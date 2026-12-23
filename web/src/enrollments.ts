/** What an admin can do with enrollments, and the table for a registration form. */

import type { Schemas } from "./api/client.ts";
import type { FieldName, Profile } from "./crypto/vault.ts";
import { STATUSES } from "./labels.ts";
import type { Table } from "./tables.ts";
import { FIELDS } from "./vault/fields.ts";

type Enrollment = Schemas["EnrollmentView"];
type Status = Schemas["Status"];

const NEXT: Readonly<Record<Status, readonly Status[]>> = {
  interested: ["approved", "cancelled"],
  approved: ["interested", "enrolled", "cancelled"],
  enrolled: ["approved", "confirmed", "cancelled"],
  confirmed: ["enrolled", "cancelled"],
  cancelled: ["interested"],
};

/** List the states for a menu: the current one, and those that can follow. */
export function nextStates(status: string): [string, string][] {
  return [status, ...(NEXT[status as Status] ?? [])].map((code) => [code, STATUSES[code] ?? code]);
}

/** A step for several enrollments at once. */
export interface Step {
  status: Status;
  from: readonly Status[];
  label: string;
  confirm?: string;
}

export const STEPS: readonly Step[] = [
  { status: "approved", from: ["interested"], label: "Aprovar" },
  {
    status: "enrolled",
    from: ["approved"],
    label: "Marcar como inscritos",
    confirm: "Marcar como inscritos? Os dados partilhados são apagados do servidor.",
  },
  { status: "confirmed", from: ["enrolled"], label: "Confirmar" },
  {
    status: "cancelled",
    from: ["interested", "approved", "enrolled", "confirmed"],
    label: "Cancelar",
    confirm: "Cancelar estas inscrições?",
  },
  { status: "interested", from: ["cancelled"], label: "Reabrir" },
];

/** Tell whether the team can still need the data of an enrollment. */
export function needsData(row: Enrollment): boolean {
  return row.status === "interested" || row.status === "approved";
}

/** Data that was decrypted, with its enrollment. It stays in memory. */
export interface OpenRow {
  row: Enrollment;
  profile: Profile;
}

/** Build the table that an organiser asks for. Only fields that somebody shared get a column. */
export function registrationTable(rows: readonly OpenRow[]): Table {
  const shared = new Set(rows.flatMap((item) => Object.keys(item.profile)));
  const fields = FIELDS.filter((field) => shared.has(field.name));
  const line = ({ row, profile }: OpenRow) => [
    row.alias,
    row.distance_name,
    row.federated ? "Sim" : "Não",
    ...fields.map((field) => shown(field.name, profile[field.name])),
  ];
  return [
    ["Atleta", "Distância", "Federado", ...fields.map((field) => field.label)],
    ...rows.map(line),
  ];
}

/** Write a value as a person reads it. */
export function shown(name: FieldName, value = ""): string {
  const options = FIELDS.find((field) => field.name === name)?.options;
  return options?.find(([code]) => code === value)?.[1] ?? value;
}
