import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { readEntry, type AuditEntry } from "../../crypto/audit.ts";
import { formatMoment } from "../../format.ts";
import { withContent, type AuditCopy, type OpenVault } from "../../vault/content.ts";
import { fieldLabel } from "../../vault/fields.ts";
import { readLog, type LogState } from "../../vault/log.ts";
import { useAction, useServices } from "../context.tsx";
import { Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded, Message } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { VaultGate } from "./Gate.tsx";
import { RaceLink } from "./Shares.tsx";
import { useVault } from "./VaultProvider.tsx";

const ACTIONS: Record<string, string> = {
  requested: "pediu os teus dados",
  shared: "partilhaste dados",
  opened: "abriu os teus dados",
  exported: "exportou os teus dados para um ficheiro",
  revoked: "a partilha foi retirada",
  enrolled: "a inscrição ficou feita, e a partilha foi apagada",
  expired: "a partilha chegou ao fim do prazo e foi apagada",
  rekeyed: "a chave da equipa mudou, e a partilha foi apagada",
  refused: "recusaste um pedido",
};

/** Who asked for, opened, or exported the data of the athlete. */
export function AccessLog() {
  return <VaultGate>{(open) => <Log open={open} />}</VaultGate>;
}

function Log({ open }: { open: OpenVault }) {
  const { api } = useServices();
  const { change } = useVault();
  const copy = open.content.audit;
  const query = useQuery({ queryKey: ["audit", copy.sequence], queryFn: () => readLog(api, copy) });
  const keep = useAction(async (audit: AuditCopy) => change((now) => withContent(now, { audit })));
  const fresh = query.data && !query.data.broken && query.data.fresh > 0 ? query.data.copy : null;
  const { act } = keep;
  useEffect(() => {
    if (fresh) {
      // The copy in the vault is what shows a later change of the log.
      act(fresh);
    }
  }, [fresh, act]);
  return (
    <>
      <Failure text={keep.error} />
      <Loaded query={query}>{(state) => <Entries state={state} />}</Loaded>
    </>
  );
}

function Entries({ state }: { state: LogState }) {
  const entries = state.copy.lines.map(readEntry).reverse();
  return (
    <Section
      title="Registo de acessos"
      intro="Cada linha está assinada e ligada à anterior. O teu cofre guarda uma cópia, para se notar se alguém a mudar."
    >
      {state.broken ? (
        <Message tone="bad">
          <p className="font-semibold">O registo do servidor não continua a tua cópia.</p>
          <p>Alguém pode ter mudado ou apagado linhas. Fala com quem gere o serviço.</p>
        </Message>
      ) : (
        <Message tone="good">O registo está completo e as assinaturas estão certas.</Message>
      )}
      {entries.length > 0 ? (
        <ol className="divide-y divide-line">
          {entries.map((entry) => (
            <Entry key={entry.sequence} entry={entry} />
          ))}
        </ol>
      ) : (
        <Empty title="Ainda não há acessos">Ninguém pediu nem abriu os teus dados.</Empty>
      )}
      <p className="text-xs text-soft">
        «Exportou» é o que o navegador do administrador declara. O servidor só consegue provar que
        entregou os dados cifrados.
      </p>
    </Section>
  );
}

function Entry({ entry }: { entry: AuditEntry }) {
  const { read } = useServices();
  const me = useMe();
  const members = useQuery({
    ...read.members(entry.team_id),
    enabled: me.teams.some((team) => team.id === entry.team_id),
  });
  const actor = members.data?.find((member) => member.user_id === entry.actor_id)?.alias;
  const by =
    entry.actor_id && entry.actor_id !== entry.athlete_id ? `${actor ?? "Um administrador"}: ` : "";
  return (
    <li className="space-y-0.5 py-3 text-sm">
      <p className="font-medium text-ink first-letter:uppercase">
        {by}
        {ACTIONS[entry.action] ?? entry.action}
      </p>
      <p className="text-soft">
        {formatMoment(entry.at)} · <RaceLink teamId={entry.team_id} raceId={entry.race_id} />
      </p>
      <p className="text-xs text-soft">{entry.fields.map(fieldLabel).join(", ")}</p>
    </li>
  );
}
