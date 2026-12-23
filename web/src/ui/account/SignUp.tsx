import { Link } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { Page } from "../parts/Page.tsx";
import { Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";

/** The fields for a new password. */
export function NewPassword() {
  return (
    <Input
      label="Palavra-passe"
      name="password"
      type="password"
      autoComplete="new-password"
      minLength={12}
      required
      help="Pelo menos 12 caracteres. Três ou quatro palavras soltas são uma boa escolha."
    />
  );
}

/** The field for the name that teammates see. */
export function Alias({ initial }: { initial?: string }) {
  return (
    <Input
      label="Nome na equipa"
      name="alias"
      maxLength={60}
      required
      defaultValue={initial}
      autoComplete="nickname"
      help="É o que os outros veem. Pode ser uma alcunha."
    />
  );
}

/** Create an account. The answer is the same for a known address. */
export function SignUp() {
  const { api } = useServices();
  const signUp = useAction((form: FormData) =>
    ask(
      api.POST("/api/v1/auth/register", {
        body: {
          email: value(form, "email"),
          alias: value(form, "alias"),
          password: String(form.get("password")),
        },
      }),
    ),
  );
  return (
    <Page
      title="Criar conta"
      width="narrow"
      intro="A conta serve para entrares. Os teus dados pessoais ficam num cofre à parte, cifrado neste dispositivo."
    >
      {signUp.done ? (
        <Message tone="good">
          <p className="font-semibold">Vê o teu e-mail.</p>
          <p>Enviámos uma ligação para confirmares o endereço. Depois já podes entrar.</p>
        </Message>
      ) : (
        <Form onSubmit={signUp.act} submit="Criar conta" busy={signUp.busy} error={signUp.error}>
          <Input label="E-mail" name="email" type="email" autoComplete="username" required />
          <Alias />
          <NewPassword />
        </Form>
      )}
      <Link to="/entrar" className={buttonClass("link")}>
        Já tenho conta
      </Link>
    </Page>
  );
}
