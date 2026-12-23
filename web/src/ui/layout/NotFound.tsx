import { Link } from "react-router";

import { Page } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";

/** The page for an address that does not exist, or that this account may not see. */
export function NotFound() {
  return (
    <Page
      title="Página não encontrada"
      width="narrow"
      intro="O endereço está errado, ou a tua conta não tem acesso a esta página."
    >
      <Link to="/" className={buttonClass()}>
        Voltar ao início
      </Link>
    </Page>
  );
}
