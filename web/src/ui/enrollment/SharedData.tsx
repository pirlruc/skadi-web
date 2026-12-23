import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { registrationTable } from "../../enrollments.ts";
import { tableFile } from "../../files.ts";
import { count } from "../../labels.ts";
import type { OpenVault } from "../../vault/content.ts";
import { openShared, type Opened } from "../../vault/openShared.ts";
import { useAction, useServices } from "../context.tsx";
import { useRaceId } from "../race/RacePage.tsx";
import { download } from "../parts/download.ts";
import { Action } from "../parts/Form.tsx";
import { Section, Wide } from "../parts/Page.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";

type Enrollment = Schemas["EnrollmentView"];

/** Open what athletes shared. The data exists only on this page, and goes away with it. */
export function SharedData({ rows }: { rows: readonly Enrollment[] }) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <Section
      title="Dados partilhados"
      intro={`${count(rows.length, "atleta partilhou", "atletas partilharam")} dados. Abrem-se só neste dispositivo. Abrir e exportar ficam no registo de cada atleta.`}
    >
      <VaultGate>{(open) => <Opener rows={rows} open={open} />}</VaultGate>
    </Section>
  );
}

function Opener({ rows, open }: { rows: readonly Enrollment[]; open: OpenVault }) {
  const { api } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const [opened, setOpened] = useState<Opened | null>(null);
  const read = useAction(() => openShared(api, open, team.id, raceId, rows), setOpened);
  if (!opened) {
    return (
      <div className="space-y-3">
        <Failure text={read.error} />
        <Action look="main" busy={read.busy} onClick={() => read.act()}>
          Abrir dados
        </Action>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {opened.failed.length > 0 ? (
        <Message tone="warn">
          Não foi possível abrir os dados de: {opened.failed.join(", ")}. Pede-os outra vez.
        </Message>
      ) : null}
      {opened.rows.length > 0 ? <OpenTable opened={opened} /> : null}
      <Action onClick={() => setOpened(null)}>Fechar dados</Action>
    </div>
  );
}

function OpenTable({ opened }: { opened: Opened }) {
  const { api } = useServices();
  const team = useTeam();
  const [head = [], ...lines] = registrationTable(opened.rows);
  const save = useAction(async (kind: "csv" | "xlsx") => {
    const file = await tableFile([head, ...lines], kind);
    // The log comes first, so no file exists that it does not know about.
    const body = { enrollment_ids: opened.rows.map((item) => item.row.id) };
    await ask(
      api.POST("/api/v1/teams/{team_id}/envelopes/exported", {
        params: { path: { team_id: team.id } },
        body,
      }),
    );
    download(file, `inscricoes.${kind}`);
  });
  const warning = `Vais guardar ${count(lines.length, "linha", "linhas")} com os campos: ${head.join(", ")}. O ficheiro não fica cifrado. Continuar?`;
  return (
    <>
      <Wide label="Tabela de dados">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="text-xs text-soft">
            <tr>
              {head.map((name) => (
                <th key={name} scope="col" className="py-1.5 pr-4 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((line, index) => (
              <tr key={opened.rows[index]?.row.id}>
                {line.map((cell, column) => (
                  <td key={head[column]} className="py-2 pr-4 text-ink select-all">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
      <Failure text={save.error} />
      <div className="flex flex-wrap gap-2">
        <Action busy={save.busy} confirm={warning} onClick={() => save.act("xlsx")}>
          Exportar XLSX
        </Action>
        <Action busy={save.busy} confirm={warning} onClick={() => save.act("csv")}>
          Exportar CSV
        </Action>
      </div>
      <p className="text-xs text-soft">
        O ficheiro não está cifrado. Apaga-o depois de inscreveres a equipa.
      </p>
    </>
  );
}
