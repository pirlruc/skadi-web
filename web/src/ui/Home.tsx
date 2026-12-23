import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ShieldAlert, Users } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";

import { ask } from "../api/client.ts";
import { formatDay, today } from "../format.ts";
import { expiring } from "../vault/fields.ts";
import { useAction, useServices } from "./context.tsx";
import { Form, Input, value } from "./parts/Form.tsx";
import { Page, Section } from "./parts/Page.tsx";
import { Message } from "./parts/States.tsx";
import { PANEL } from "./parts/styles.ts";
import { useMe } from "./session.tsx";
import { useVault } from "./vault/VaultProvider.tsx";

/** Documents of the vault that end soon. A closed vault only says that there is one. */
export function ExpiryAlert() {
  const { open, stored } = useVault();
  const now = today();
  if (open) {
    const ending = expiring(open.content.profile, now);
    return ending.length > 0 ? (
      <Message tone="warn">
        {ending.map((item) => (
          <p key={item.name}>
            {item.label}: {item.expired ? "caducou a" : "termina a"} {formatDay(item.day)}.
          </p>
        ))}
        <Link to="/cofre" className="font-semibold underline">
          Atualizar o cofre
        </Link>
      </Message>
    ) : null;
  }
  return stored?.remindFrom && stored.remindFrom <= now ? (
    <Message tone="warn">
      <p>Um documento do teu cofre está a chegar ao fim da validade.</p>
      <Link to="/cofre" className="font-semibold underline">
        Abrir o cofre
      </Link>
    </Message>
  ) : null;
}

/** Questions of teams that wait for an answer. */
export function QuestionAlert() {
  const { read } = useServices();
  const waiting = useQuery(read.questions()).data?.length ?? 0;
  return waiting > 0 ? (
    <Link
      to="/cofre/partilhas"
      className={`${PANEL} flex items-center gap-3 p-4 text-sm font-medium text-ink hover:bg-strong`}
    >
      <ShieldAlert aria-hidden="true" className="size-5 text-accent" />
      <span className="flex-1">
        {waiting === 1 ? "Uma equipa pediu" : "As equipas pediram"} os teus dados para te inscrever.
      </span>
      <ChevronRight aria-hidden="true" className="size-5 text-soft" />
    </Link>
  ) : null;
}

/** The first page: the only team, a list of teams, or a form to create one. */
export function Home() {
  const { teams, alias } = useMe();
  // Only on arrival: who creates a first team here goes to its members instead.
  const [only] = useState(() => (teams.length === 1 ? teams[0] : undefined));
  if (only) {
    return <Navigate to={`/equipas/${only.id}`} replace />;
  }
  return (
    <Page title={`Olá, ${alias}`} width="narrow">
      <ExpiryAlert />
      <QuestionAlert />
      {teams.length > 0 ? (
        <ul className="space-y-2">
          {teams.map((team) => (
            <li key={team.id}>
              <Link
                to={`/equipas/${team.id}`}
                className={`${PANEL} flex items-center gap-3 p-4 font-medium text-ink hover:bg-strong`}
              >
                <Users aria-hidden="true" className="size-5 text-accent" />
                <span className="flex-1">{team.name}</span>
                <ChevronRight aria-hidden="true" className="size-5 text-soft" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-soft">
          Ainda não estás em nenhuma equipa. Pede um convite a quem a administra, ou cria uma.
        </p>
      )}
      <NewTeam />
    </Page>
  );
}

/** Create a team. The creator is its first admin. */
export function NewTeam() {
  const { api } = useServices();
  const navigate = useNavigate();
  const create = useAction(
    (form: FormData) => ask(api.POST("/api/v1/teams", { body: { name: value(form, "name") } })),
    (team) => void navigate(`/equipas/${team.id}/membros`),
  );
  return (
    <Section title="Criar equipa">
      <Form
        onSubmit={create.act}
        submit="Criar equipa"
        busy={create.busy}
        error={create.error}
        look="quiet"
      >
        <Input label="Nome da equipa" name="name" required maxLength={80} />
      </Form>
    </Section>
  );
}
