import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import type { Schemas } from "../../api/client.ts";
import { fingerprint } from "../../crypto/envelope.ts";
import type { OpenVault } from "../../vault/content.ts";
import {
  checkTeamKey,
  createTeamKey,
  grantTeamKey,
  openTeamKey,
  rememberTeamKey,
  type TeamKeyTrust,
} from "../../vault/teamKey.ts";
import { checkAdmin, printOfAdmin, trustAdmin, type AdminTrust } from "../../vault/trust.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { Badge, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";
import { useVault } from "../vault/VaultProvider.tsx";

type KeyView = Schemas["KeyView"];
type AdminKey = Schemas["AdminKey"];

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

/**
 * Open the own copy and compare the key with the one that this admin accepted. Only the public
 * facts stay in the cache. The private key is dropped as soon as it was checked.
 */
function useOwnKey(view: KeyView, open: OpenVault) {
  const team = useTeam();
  return useQuery({
    queryKey: [
      "own-team-key",
      team.id,
      view.version,
      view.public_key,
      open.content.trusted[team.id],
    ],
    queryFn: async () => {
      const { publicKey } = await openTeamKey(open, team.id, view);
      return checkTeamKey(open, team.id, publicKey);
    },
    enabled: view.usable && view.own_wrap !== null,
    retry: false,
    gcTime: 0,
  });
}

/** Remember the print of a key that passed the check and that nothing in the vault knew before. */
function useRememberFirst(print: string | null): void {
  const { change } = useVault();
  const team = useTeam();
  useEffect(() => {
    if (print) {
      void change(rememberTeamKey(team.id, print)).catch(() => undefined);
    }
  }, [print, change, team.id]);
}

/** Say that the key is not the accepted one, and let the admin accept it after a comparison. */
function Changed({ print }: { print: string }) {
  const { change } = useVault();
  const team = useTeam();
  const confirm = useAction(() => change(rememberTeamKey(team.id, print)));
  return (
    <Message tone="warn">
      <p className="font-semibold">A chave da equipa não é a que aceitaste.</p>
      <p>
        Compara o código com outro administrador, por voz ou em pessoa. Até lá, ninguém recebe
        acesso.
      </p>
      <Failure text={confirm.error} />
      <Action busy={confirm.busy} onClick={() => confirm.act()}>
        Confirmar a chave nova
      </Action>
    </Message>
  );
}

const CHECKED =
  "Impressão da chave, tirada da tua cópia. Diz este código aos atletas que o quiserem confirmar:";
const LISTED =
  "Impressão da chave que o servidor mostra. Ainda não a verificaste, porque não tens uma cópia:";

type Found = { trust: TeamKeyTrust; fingerprint: string };

function Shown({ found, listed }: { found: Found | undefined; listed: string | undefined }) {
  return (
    <>
      <p className="text-soft">{found ? CHECKED : LISTED}</p>
      <p className="font-mono text-lg font-semibold tracking-wide text-ink">
        {(found ? found.fingerprint : listed) ?? "…"}
      </p>
      {found?.trust === "changed" ? <Changed print={found.fingerprint} /> : null}
    </>
  );
}

function Print({ view, open }: { view: KeyView; open: OpenVault }) {
  const team = useTeam();
  const own = useOwnKey(view, open);
  const listed = useQuery({
    queryKey: ["print", team.id, view.public_key],
    queryFn: () => fingerprint(team.id, view.public_key ?? ""),
    enabled: own.data === undefined && !own.isError,
  });
  useRememberFirst(own.data?.trust === "new" ? own.data.fingerprint : null);
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
      <Failure text={own.error ? own.error.message : ""} />
      <Shown found={own.data} listed={listed.data} />
    </div>
  );
}

function TeamKey({ view, open }: { view: KeyView; open: OpenVault }) {
  const { api } = useServices();
  const { change } = useVault();
  const team = useTeam();
  const [skipped, setSkipped] = useState<AdminKey[]>([]);
  const create = useAction(
    async () => {
      const made = await createTeamKey(api, open, team.id, view);
      await change(rememberTeamKey(team.id, made.fingerprint));
      return made;
    },
    (made) => setSkipped(made.skipped),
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
        <Skipped admins={skipped} />
        <Action look="main" busy={create.busy} onClick={() => create.act()}>
          Criar chave da equipa
        </Action>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Print view={view} open={open} />
      <Failure text={create.error} />
      <Skipped admins={skipped} />
      <ul className="divide-y divide-line">
        {view.admins.map((admin) => (
          <Admin key={admin.user_id} admin={admin} view={view} open={open} />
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

/** The admins that got no copy of a new key, because nobody compared their key. */
function Skipped({ admins }: { admins: AdminKey[] }) {
  return admins.length > 0 ? (
    <Message tone="warn">
      <p className="font-semibold">Sem cópia da chave nova:</p>
      <p>
        {admins.map((admin) => admin.alias).join(", ")}. A chave destas pessoas ainda não foi
        confirmada. Confirma-a abaixo, e dá acesso depois.
      </p>
    </Message>
  ) : null;
}

function Admin({ admin, view, open }: { admin: AdminKey; view: KeyView; open: OpenVault }) {
  const state = checkAdmin(open.content, open.document.user_id, admin);
  return (
    <li className="space-y-2 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-ink">{admin.alias}</span>
        <AdminState admin={admin} state={state} view={view} open={open} />
      </div>
    </li>
  );
}

const WARNING: Partial<Record<AdminTrust, string>> = {
  new: "Não confirmado",
  "first-use": "Não confirmado",
  changed: "A chave mudou",
};

function AdminState({
  admin,
  state,
  view,
  open,
}: {
  admin: AdminKey;
  state: AdminTrust;
  view: KeyView;
  open: OpenVault;
}) {
  const grant = useGrant(admin, view, open);
  if (state === "no-vault") {
    return <Badge tone="warn">Ainda não tem cofre</Badge>;
  }
  const canGrant = view.own_wrap !== null && !admin.has_key;
  if (state === "known" || state === "self") {
    return admin.has_key ? (
      <Badge tone="good">Pode abrir dados</Badge>
    ) : (
      <Granting grant={grant} admin={admin} canGrant={canGrant} />
    );
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {admin.has_key ? <Badge tone="good">Pode abrir dados</Badge> : null}
        <Badge tone="warn">{WARNING[state]}</Badge>
      </div>
      <Compare admin={admin} state={state} canGrant={canGrant} grant={grant} />
    </div>
  );
}

/** Which of the two steps to take: record that the key was compared, and seal a copy to it. */
interface Step {
  confirm: boolean;
  grant: boolean;
}

/** Give a copy of the key to an admin whose key was compared, or confirm the key first. */
function useGrant(admin: AdminKey, view: KeyView, open: OpenVault) {
  const { api } = useServices();
  const { change } = useVault();
  const team = useTeam();
  return useAction(async (step: Step) => {
    let current = open;
    if (step.confirm) {
      await change(async (now) => (current = await trustAdmin(now, admin)));
    }
    if (step.grant) {
      await grantTeamKey(api, current, team.id, view, admin);
    }
  });
}

function Granting({
  grant,
  admin,
  canGrant,
}: {
  grant: ReturnType<typeof useGrant>;
  admin: AdminKey;
  canGrant: boolean;
}) {
  if (!canGrant) {
    return <Badge tone="warn">Sem cópia da chave</Badge>;
  }
  return (
    <div className="space-y-1 text-right">
      <Failure text={grant.error} />
      <Action
        busy={grant.busy}
        onClick={() => grant.act({ confirm: false, grant: true })}
        label={`Dar acesso a ${admin.alias}`}
      >
        Dar acesso
      </Action>
    </div>
  );
}

/** Show the fingerprint of an admin key, so that two people can compare it before a copy is sealed. */
function Compare({
  admin,
  state,
  canGrant,
  grant,
}: {
  admin: AdminKey;
  state: AdminTrust;
  canGrant: boolean;
  grant: ReturnType<typeof useGrant>;
}) {
  const [shown, setShown] = useState(false);
  const print = useQuery({
    queryKey: ["admin-print", admin.user_id, admin.public_key],
    queryFn: () => printOfAdmin(admin),
    enabled: shown,
  });
  if (!shown) {
    return (
      <Action onClick={() => setShown(true)} label={`Comparar a impressão de ${admin.alias}`}>
        Comparar impressão
      </Action>
    );
  }
  return (
    <div className="space-y-2 rounded-lg bg-muted p-3">
      <p className="text-soft">
        {state === "changed"
          ? `A chave de ${admin.alias} mudou desde que a confirmaste. Pode ter sido um cofre novo, ou o servidor a trocá-la.`
          : `Pede a ${admin.alias} a impressão da chave dela, por voz ou em pessoa, não pelo Skadi.`}
      </p>
      <p className="font-mono text-lg font-semibold tracking-wide text-ink">{print.data ?? "…"}</p>
      <Failure text={grant.error} />
      <div className="flex flex-wrap gap-2">
        {canGrant ? (
          <Action
            look="main"
            busy={grant.busy || !print.data}
            onClick={() => grant.act({ confirm: true, grant: true })}
            label={`Confirmar e dar acesso a ${admin.alias}`}
          >
            Confirmar e dar acesso
          </Action>
        ) : (
          <Action
            busy={grant.busy || !print.data}
            onClick={() => grant.act({ confirm: true, grant: false })}
            label={`Confirmar a impressão de ${admin.alias}`}
          >
            Confirmar impressão
          </Action>
        )}
      </div>
    </div>
  );
}
