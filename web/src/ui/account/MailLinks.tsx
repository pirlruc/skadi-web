/** The pages that links in mails open. The token is in the fragment, which no server sees. */

import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { Page } from "../parts/Page.tsx";
import { Failure, Loading, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { NewPassword } from "./SignUp.tsx";

/** Read the token of a link. */
export function useLinkToken(): string {
  return useLocation().hash.slice(1);
}

const TO_SIGN_IN = (
  <Link to="/entrar" className={buttonClass()}>
    Entrar
  </Link>
);

/** Confirm the address of a new account. */
export function Verify() {
  const { api } = useServices();
  const token = useLinkToken();
  const verify = useAction(() => ask(api.POST("/api/v1/auth/verify", { body: { token } })));
  const sent = useRef(false);
  const { act } = verify;
  useEffect(() => {
    if (!sent.current) {
      sent.current = true;
      act();
    }
  }, [act]);
  return (
    <Page title="Confirmar o endereço" width="narrow">
      {verify.done ? (
        <>
          <Message tone="good">O teu endereço está confirmado.</Message>
          {TO_SIGN_IN}
        </>
      ) : null}
      {verify.error ? <Failure text={verify.error} /> : null}
      {verify.done || verify.error ? null : <Loading />}
    </Page>
  );
}

/** Ask for a link to choose a new password. */
export function ForgotPassword() {
  const { api } = useServices();
  const forgot = useAction((form: FormData) =>
    ask(api.POST("/api/v1/auth/password/forgot", { body: { email: value(form, "email") } })),
  );
  return (
    <Page
      title="Nova palavra-passe"
      width="narrow"
      intro="Enviamos uma ligação para o teu e-mail. A frase-passe do cofre é outra, e não muda."
    >
      {forgot.done ? (
        <Message tone="good">
          Se houver uma conta com esse endereço, a ligação já vai a caminho.
        </Message>
      ) : (
        <Form onSubmit={forgot.act} submit="Enviar ligação" busy={forgot.busy} error={forgot.error}>
          <Input label="E-mail" name="email" type="email" autoComplete="username" required />
        </Form>
      )}
    </Page>
  );
}

/** Choose a new password with the link of a mail. */
export function ResetPassword() {
  const { api } = useServices();
  const token = useLinkToken();
  const reset = useAction((form: FormData) =>
    ask(
      api.POST("/api/v1/auth/password/reset", {
        body: { token, password: String(form.get("password")) },
      }),
    ),
  );
  return (
    <Page title="Nova palavra-passe" width="narrow">
      {reset.done ? (
        <>
          <Message tone="good">
            A palavra-passe mudou. Os outros dispositivos têm de entrar outra vez.
          </Message>
          {TO_SIGN_IN}
        </>
      ) : (
        <Form onSubmit={reset.act} submit="Guardar" busy={reset.busy} error={reset.error}>
          <NewPassword />
        </Form>
      )}
    </Page>
  );
}
