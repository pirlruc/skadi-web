import { Plus, Trash2 } from "lucide-react";

import {
  draftProblems,
  EMPTY_DRAFT,
  PAST_LABELS,
  type Draft,
  type PastColumn,
} from "../../pastRaces.ts";
import { count } from "../../labels.ts";
import { Action } from "../parts/Form.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { CONTROL } from "../parts/styles.ts";

const COLUMNS = Object.entries(PAST_LABELS) as [PastColumn, string][];
const WIDTHS: Readonly<Record<PastColumn, string>> = {
  year: "min-w-20",
  name: "min-w-56",
  athletes: "min-w-20",
  distances: "min-w-32",
  rating: "min-w-20",
  notes: "min-w-48",
};

interface Props {
  drafts: readonly Draft[];
  onChange: (drafts: Draft[]) => void;
  onSend: () => void;
  onCancel: () => void;
  busy: boolean;
  error: string;
}

/** Check and correct lines before they are sent. */
export function DraftTable({ drafts, onChange, onSend, onCancel, busy, error }: Props) {
  const wrong = drafts.filter((draft) => Object.keys(draftProblems(draft)).length > 0).length;
  const change = (index: number, column: PastColumn, text: string) =>
    onChange(drafts.map((draft, at) => (at === index ? { ...draft, [column]: text } : draft)));
  return (
    <div className="space-y-4">
      {wrong > 0 ? (
        <Message tone="warn">
          {count(wrong, "linha precisa", "linhas precisam")} de correção.
        </Message>
      ) : null}
      <div
        className="max-h-[60vh] overflow-auto"
        tabIndex={0}
        role="region"
        aria-label="Linhas a importar"
      >
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface text-left text-xs text-soft">
            <tr>
              {COLUMNS.map(([column, label]) => (
                <th key={column} scope="col" className="p-1.5 font-medium">
                  {label}
                </th>
              ))}
              <th scope="col" className="p-1.5">
                <span className="sr-only">Apagar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {drafts.map((draft, index) => (
              <DraftLine
                key={index}
                draft={draft}
                number={index + 1}
                onChange={(column, text) => change(index, column, text)}
                onDelete={() => onChange(drafts.filter((_, at) => at !== index))}
              />
            ))}
          </tbody>
        </table>
      </div>
      <Failure text={error} />
      <div className="flex flex-wrap gap-2">
        <Action look="main" busy={busy || wrong > 0 || drafts.length === 0} onClick={onSend}>
          Importar {count(drafts.length, "prova", "provas")}
        </Action>
        <Action onClick={() => onChange([...drafts, EMPTY_DRAFT])}>
          <Plus aria-hidden="true" className="size-4" />
          Acrescentar linha
        </Action>
        <Action look="link" onClick={onCancel}>
          Desistir
        </Action>
      </div>
    </div>
  );
}

function DraftLine({
  draft,
  number,
  onChange,
  onDelete,
}: {
  draft: Draft;
  number: number;
  onChange: (column: PastColumn, text: string) => void;
  onDelete: () => void;
}) {
  const problems = draftProblems(draft);
  return (
    <tr className="align-top">
      {COLUMNS.map(([column, label]) => (
        <td key={column} className={`p-1 ${WIDTHS[column]}`}>
          <input
            aria-label={`${label}, linha ${number}`}
            aria-invalid={problems[column] ? true : undefined}
            value={draft[column]}
            onChange={(event) => onChange(column, event.target.value)}
            className={CONTROL}
          />
          {problems[column] ? (
            <p className="pt-0.5 text-xs font-medium text-danger">{problems[column]}</p>
          ) : null}
        </td>
      ))}
      <td className="p-1">
        <Action look="link" label={`Apagar linha ${number}`} onClick={onDelete}>
          <Trash2 aria-hidden="true" className="size-4" />
        </Action>
      </td>
    </tr>
  );
}
