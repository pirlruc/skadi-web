import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatCents } from "../../format.ts";
import { useServices } from "../context.tsx";
import { Facts, Page, Section, Wide } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { useTeam } from "../session.tsx";

type Total = Schemas["Total"];

/** What a season costs: by race and by athlete. */
export function BudgetPage() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.budget(team.id, useYear()));
  return (
    <Page
      title="Orçamento"
      width="wide"
      back={{ to: `/equipas/${team.id}/membros`, label: "Equipa" }}
      actions={<YearSwitch />}
      intro="Conta as inscrições aprovadas, feitas e confirmadas."
    >
      <Loaded query={query}>
        {({ races, athletes }) =>
          races.length > 0 ? (
            <>
              <Season races={races} />
              <Section title="Por prova">
                <Totals
                  label="Custos por prova"
                  rows={races}
                  link={(id) => `/equipas/${team.id}/provas/${id}/inscricoes`}
                />
              </Section>
              <Section title="Por atleta">
                <Totals label="Custos por atleta" rows={athletes} />
              </Section>
            </>
          ) : (
            <Empty title="Sem custos neste ano" />
          )
        }
      </Loaded>
    </Page>
  );
}

const sum = (rows: readonly Total[], read: (row: Total) => number) =>
  formatCents(rows.reduce((total, row) => total + read(row), 0));

function Season({ races }: { races: readonly Total[] }) {
  return (
    <Section title="Época">
      <Facts
        rows={[
          ["Total", sum(races, (row) => row.total_cents)],
          ["Parte da equipa", sum(races, (row) => row.team_cents)],
          ["Parte dos atletas", sum(races, (row) => row.athlete_cents)],
          ["Por acertar", sum(races, (row) => row.pending_cents)],
        ]}
      />
    </Section>
  );
}

const COLUMNS = [
  ["Inscrições", (row: Total) => String(row.enrollments)],
  ["Total", (row: Total) => formatCents(row.total_cents)],
  ["Equipa", (row: Total) => formatCents(row.team_cents)],
  ["Atletas", (row: Total) => formatCents(row.athlete_cents)],
  ["Por acertar", (row: Total) => formatCents(row.pending_cents)],
] as const;

function Totals({
  label,
  rows,
  link,
}: {
  label: string;
  rows: readonly Total[];
  link?: (id: string) => string;
}) {
  return (
    <Wide label={label}>
      <table className="w-full text-sm">
        <thead className="text-xs text-soft">
          <tr>
            <th scope="col" className="py-1.5 pr-4 text-left font-medium">
              Nome
            </th>
            {COLUMNS.map(([label]) => (
              <th
                key={label}
                scope="col"
                className="py-1.5 pl-4 text-right font-medium whitespace-nowrap"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="py-2 pr-4 text-left font-medium text-ink">
                {link ? (
                  <Link to={link(row.id)} className="text-link underline-offset-4 hover:underline">
                    {row.name}
                  </Link>
                ) : (
                  row.name
                )}
              </th>
              {COLUMNS.map(([label, show]) => (
                <td
                  key={label}
                  className="py-2 pl-4 text-right whitespace-nowrap text-ink tabular-nums"
                >
                  {show(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Wide>
  );
}
