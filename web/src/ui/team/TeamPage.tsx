import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { formatDay } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useMe, useTeam } from "../session.tsx";
import { TeamKeyPanel } from "./TeamKeyPanel.tsx";

const ROLES: Record<string, string> = { admin: "Administração", athlete: "Atleta" };

/** The people of a team, and for admins its settings. */
export function TeamPage() {
  const team = useTeam();
  return (
    <Page title={team.name} actions={team.admin ? <AdminLinks teamId={team.id} /> : null}>
      <Members />
      {team.admin ? (
        <>
          <Invitations />
          <TeamKeyPanel />
          <Settings />
        </>
      ) : null}
      <Leave />
    </Page>
  );
}

function AdminLinks({ teamId }: { teamId: string }) {
  return (
    <>
      <Link to={`/equipas/${teamId}/orcamento`} className={buttonClass("quiet")}>
        Orçamento
      </Link>
      <Link to={`/equipas/${teamId}/historico`} className={buttonClass("quiet")}>
        Histórico
      </Link>
      <Link to={`/equipas/${teamId}/pontuacao`} className={buttonClass("quiet")}>
        Pontuação
      </Link>
    </>
  );
}

function Members() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.members(team.id));
  return (
    <Section title="Pessoas">
      <Loaded query={query}>
        {(members) => (
          <ul className="divide-y divide-line">
            {members.map((member) => (
              <Member key={member.user_id} member={member} />
            ))}
          </ul>
        )}
      </Loaded>
    </Section>
  );
}

function Member({ member }: { member: Schemas["MemberView"] }) {
  const other = useMe().id !== member.user_id;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
          {member.alias}
          {member.role === "admin" ? <Badge tone="info">{ROLES.admin}</Badge> : null}
        </p>
        {member.email ? <p className="break-all text-soft">{member.email}</p> : null}
      </div>
      {useTeam().admin && other ? <MemberActions member={member} /> : null}
    </li>
  );
}

const ROLE_ACTIONS = {
  admin: {
    role: "athlete",
    text: "Passar a atleta",
    label: "Tornar atleta",
    confirm: "Retirar a administração? A equipa vai precisar de uma chave nova.",
  },
  athlete: {
    role: "admin",
    text: "Dar administração",
    label: "Tornar administrador",
    confirm: undefined,
  },
} as const;

function MemberActions({ member }: { member: Schemas["MemberView"] }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id, user_id: member.user_id } };
  const { role, text, label, confirm } = ROLE_ACTIONS[member.role as keyof typeof ROLE_ACTIONS];
  const change = useAction(() =>
    ask(api.PUT("/api/v1/teams/{team_id}/members/{user_id}", { params, body: { role } })),
  );
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/members/{user_id}", { params })),
  );
  return (
    <div className="flex flex-wrap gap-2">
      <Action
        busy={change.busy}
        confirm={confirm}
        onClick={() => change.act()}
        label={`${label}: ${member.alias}`}
      >
        {text}
      </Action>
      <Action
        look="danger"
        busy={remove.busy}
        confirm={`Remover ${member.alias} da equipa?`}
        onClick={() => remove.act()}
        label={`Remover ${member.alias}`}
      >
        Remover
      </Action>
      <Failure text={change.error || remove.error} />
    </div>
  );
}

function Invitations() {
  const { api, read } = useServices();
  const team = useTeam();
  const path = { team_id: team.id };
  const query = useQuery(read.invitations(team.id));
  const invite = useAction((form: FormData) =>
    ask(
      api.POST("/api/v1/teams/{team_id}/invitations", {
        params: { path },
        body: { email: value(form, "email"), role: value(form, "role") as Schemas["Role"] },
      }),
    ),
  );
  const cancel = useAction((id: string) =>
    ask(
      api.DELETE("/api/v1/teams/{team_id}/invitations/{invitation_id}", {
        params: { path: { ...path, invitation_id: id } },
      }),
    ),
  );
  return (
    <Section title="Convites">
      {invite.done ? <Message tone="good">O convite já vai a caminho.</Message> : null}
      <Form onSubmit={invite.act} submit="Convidar" busy={invite.busy} error={invite.error}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="E-mail" name="email" type="email" required />
          <Select
            label="Papel"
            name="role"
            defaultValue="athlete"
            options={[
              ["athlete", "Atleta"],
              ["admin", "Administração"],
            ]}
          />
        </div>
      </Form>
      <Failure text={cancel.error} />
      <Loaded query={query}>
        {(rows) => (
          <ul className="divide-y divide-line text-sm">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-all text-ink">
                  {row.email}
                  <span className="block text-xs text-soft">
                    {ROLES[row.role]}, válido até {formatDay(row.expires_at)}
                  </span>
                </span>
                <Action
                  busy={cancel.busy}
                  onClick={() => cancel.act(row.id)}
                  label={`Cancelar convite de ${row.email}`}
                >
                  Cancelar
                </Action>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </Section>
  );
}

function Settings() {
  const { api, read } = useServices();
  const id = useTeam().id;
  const query = useQuery(read.team(id));
  const save = useAction((form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}", {
        params: { path: { team_id: id } },
        body: {
          name: value(form, "name"),
          home_label: value(form, "home_label"),
          home_lat: numeric(form, "home_lat") ?? 0,
          home_lon: numeric(form, "home_lon") ?? 0,
        },
      }),
    ),
  );
  return (
    <Section
      title="Definições"
      intro="As distâncias às provas contam-se a partir da base da equipa."
    >
      <Loaded query={query}>
        {(team) => (
          <Form
            onSubmit={save.act}
            submit="Guardar"
            busy={save.busy}
            error={save.error}
            look="quiet"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome" name="name" defaultValue={team.name} required maxLength={80} />
              <Input
                label="Local da base"
                name="home_label"
                defaultValue={team.home_label}
                required
                maxLength={80}
              />
              <Input
                label="Latitude"
                name="home_lat"
                inputMode="decimal"
                defaultValue={team.home_lat}
                required
              />
              <Input
                label="Longitude"
                name="home_lon"
                inputMode="decimal"
                defaultValue={team.home_lon}
                required
              />
            </div>
          </Form>
        )}
      </Loaded>
    </Section>
  );
}

function Leave() {
  const { api } = useServices();
  const navigate = useNavigate();
  const team = useTeam();
  const path = { team_id: team.id, user_id: useMe().id };
  const leave = useAction(
    () => ask(api.DELETE("/api/v1/teams/{team_id}/members/{user_id}", { params: { path } })),
    () => void navigate("/"),
  );
  return (
    <div className="space-y-2">
      <Failure text={leave.error} />
      <Action
        look="danger"
        busy={leave.busy}
        confirm={`Sair da equipa ${team.name}? As tuas inscrições e partilhas nesta equipa são apagadas.`}
        onClick={() => leave.act()}
      >
        Sair da equipa
      </Action>
    </div>
  );
}
