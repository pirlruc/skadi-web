import { Component, type ReactNode } from "react";

import { Page } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";

interface Props {
  /** A new address gets a new try. */
  address: string;
  children: ReactNode;
}

interface State {
  failed: string | null;
  address: string;
}

/** Show a message instead of an empty screen when a page fails. React has no hook for this. */
export class Crash extends Component<Props, State> {
  override state: State = { failed: null, address: this.props.address };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: String(error) };
  }

  static getDerivedStateFromProps({ address }: Props, state: State): State | null {
    return address === state.address ? null : { failed: null, address };
  }

  override render(): ReactNode {
    return this.state.failed === null ? (
      this.props.children
    ) : (
      <Page
        title="Algo correu mal"
        width="narrow"
        intro="A página teve um erro. Os teus dados guardados não mudaram."
      >
        <button type="button" onClick={() => window.location.reload()} className={buttonClass()}>
          Carregar outra vez
        </button>
      </Page>
    );
  }
}
