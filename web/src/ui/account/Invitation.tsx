import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, value } from "../parts/Form.tsx";
import { Page } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useLinkToken } from "./MailLinks.tsx";
import { Alias, NewPassword } from "./SignUp.tsx";

/** Join a team with the link of an invitation, with or without an account. */
export function Invitation() {
  const { api, read } = useServices();
  const token = useLinkToken();
  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => ask(api.POST("/api/v1/invitations/preview", { body: { token } })),
  });
  const me = useQuery(read.me());
  return (
    <Page title="Convite" width="narrow">
      <Loaded query={preview}>
        {(invitation) => (
          <>
            <Message>
              <p>
                A equipa <strong>{invitation.team}</strong> convidou {invitation.email} para{" "}
                {invitation.role === "admin" ? "administrar a equipa" : "participar como atleta"}.
              </p>
            </Message>
            <Loaded query={me}>
              {(account) =>
                account ? (
                  <Accept token={token} email={account.email} />
                ) : (
                  <Register token={token} invitation={invitation} />
                )
              }
            </Loaded>
          </>
        )}
      </Loaded>
    </Page>
  );
}

function Accept({ token, email }: { token: string; email: string }) {
  const { api } = useServices();
  const navigate = useNavigate();
  const accept = useAction(
    () => ask(api.POST("/api/v1/invitations/accept", { body: { token } })),
    (team) => void navigate(`/equipas/${team.id}`),
  );
  return (
    <div className="space-y-3">
      <p className="text-sm text-soft">Entraste como {email}.</p>
      <Failure text={accept.error} />
      <Action look="main" busy={accept.busy} onClick={() => accept.act()}>
        Aceitar convite
      </Action>
    </div>
  );
}

function Register({
  token,
  invitation,
}: {
  token: string;
  invitation: Schemas["InvitationPreview"];
}) {
  const { api } = useServices();
  const here = `/convite#${token}`;
  const register = useAction((form: FormData) =>
    ask(
      api.POST("/api/v1/invitations/register", {
        body: { token, alias: value(form, "alias"), password: String(form.get("password")) },
      }),
    ),
  );
  if (register.done) {
    return (
      <>
        <Message tone="good">
          A tua conta está pronta e já fazes parte da equipa {invitation.team}.
        </Message>
        <Link to="/entrar" className={buttonClass()}>
          Entrar
        </Link>
      </>
    );
  }
  return (
    <>
      <Form
        onSubmit={register.act}
        submit="Criar conta e aceitar"
        busy={register.busy}
        error={register.error}
      >
        <Alias />
        <NewPassword />
      </Form>
      <Link to={`/entrar?from=${encodeURIComponent(here)}`} className={buttonClass("link")}>
        Já tenho conta
      </Link>
    </>
  );
}
