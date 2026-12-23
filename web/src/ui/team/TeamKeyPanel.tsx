import { useQuery } from "@tanstack/react-query";

import type { Schemas } from "../../api/client.ts";
import { fingerprint } from "../../crypto/envelope.ts";
import type { OpenVault } from "../../vault/content.ts";
import { createTeamKey, grantTeamKey } from "../../vault/teamKey.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";

type KeyView = Schemas["KeyView"];

/** The key that lets admins open what athletes share. */
export function TeamKeyPanel() {
  const { read } = useServices();
  const query = useQuery(read.teamKey(useTeam().id));
  return (
    <Section
      title="Chave da equipa"
      intro="Os atletas cifram os dados para esta chave. Só os administradores com uma cópia os conseguem abrir."
    >
      <Loaded query={query}>
        {(view) => <VaultGate>{(open) => <TeamKey view={view} open={open} />}</VaultGate>}
      </Loaded>
    </Section>
  );
}

function Print({ view }: { view: KeyView }) {
  const team = useTeam();
  const query = useQuery({
    queryKey: ["print", team.id, view.public_key],
    queryFn: () => fingerprint(team.id, view.public_key ?? ""),
  });
  return (
    <div className="rounded-lg bg-muted p-3 text-sm">
      <p className="text-soft">
        Impressão da chave. Diz este código aos atletas que o quiserem confirmar:
      </p>
      <p className="font-mono text-lg font-semibold tracking-wide text-ink">{query.data ?? "…"}</p>
    </div>
  );
}

function TeamKey({ view, open }: { view: KeyView; open: OpenVault }) {
  const { api } = useServices();
  const team = useTeam();
  const create = useAction(() => createTeamKey(api, team.id, view));
  const grant = useAction((admin: Schemas["AdminKey"]) =>
    grantTeamKey(api, open, team.id, view, admin),
  );
  if (!view.usable) {
    return (
      <div className="space-y-3">
        <Message tone="warn">
          {view.version === 0
            ? "A equipa ainda não tem chave. Sem ela, ninguém consegue partilhar dados."
            : "Saiu um administrador. Cria uma chave nova, para que deixe de abrir o que for partilhado a partir de agora."}
        </Message>
        <Failure text={create.error} />
        <Action look="main" busy={create.busy} onClick={() => create.act()}>
          Criar chave da equipa
        </Action>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Print view={view} />
      <Failure text={grant.error || create.error} />
      <ul className="divide-y divide-line">
        {view.admins.map((admin) => (
          <li
            key={admin.user_id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <span className="font-medium text-ink">{admin.alias}</span>
            <AdminState
              admin={admin}
              canGrant={view.own_wrap !== null}
              busy={grant.busy}
              onGrant={() => grant.act(admin)}
            />
          </li>
        ))}
      </ul>
      <Action
        busy={create.busy}
        confirm="Criar uma chave nova? As partilhas abertas são apagadas, e os atletas têm de partilhar outra vez."
        onClick={() => create.act()}
      >
        Trocar a chave
      </Action>
    </div>
  );
}

function AdminState({
  admin,
  canGrant,
  busy,
  onGrant,
}: {
  admin: Schemas["AdminKey"];
  canGrant: boolean;
  busy: boolean;
  onGrant: () => void;
}) {
  if (admin.has_key) {
    return <Badge tone="good">Pode abrir dados</Badge>;
  }
  if (!admin.public_key) {
    return <Badge tone="warn">Ainda não tem cofre</Badge>;
  }
  return canGrant ? (
    <Action busy={busy} onClick={onGrant} label={`Dar acesso a ${admin.alias}`}>
      Dar acesso
    </Action>
  ) : (
    <Badge tone="warn">Sem cópia da chave</Badge>
  );
}
