import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router";

import { ask } from "../../api/client.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, value } from "../parts/Form.tsx";
import { Page } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";

/** Return the page to open after signing in. Only addresses of this app count. */
function destination(from: string | null): string {
  return from !== null && /^\/(?![/\\])/.test(from) ? from : "/";
}

/** Sign in with e-mail and password. */
export function SignIn() {
  const { api } = useServices();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const cache = useQueryClient();
  const login = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/auth/login", {
          body: { email: value(form, "email"), password: String(form.get("password")) },
        }),
      ),
    () => {
      // Nothing that another account read may stay.
      cache.clear();
      void navigate(destination(search.get("from")), { replace: true });
    },
  );
  return (
    <Page title="Entrar" width="narrow">
      <Form
        onSubmit={login.act}
        submit="Entrar"
        busy={login.busy}
        error={login.error}
        extra={
          <Link to="/recuperar" className={buttonClass("link")}>
            Esqueci-me da palavra-passe
          </Link>
        }
      >
        <Input label="E-mail" name="email" type="email" autoComplete="username" required />
        <Input
          label="Palavra-passe"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Form>
      <p className="text-sm text-soft">
        Ainda não tens conta?{" "}
        <Link to="/criar-conta" className={buttonClass("link")}>
          Criar conta
        </Link>
      </p>
    </Page>
  );
}
