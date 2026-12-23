import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";

import { useMe, useTeam } from "./session.tsx";
import { useVault } from "./vault/VaultProvider.tsx";

const hooks = { me: useMe, team: useTeam, vault: useVault };

for (const [name, hook] of Object.entries(hooks)) {
  test(`the hook of the ${name} refuses to run outside the part of the app that provides it`, (t) => {
    cleanup();
    t.mock.method(console, "error", () => undefined);
    function Probe() {
      hook();
      return null;
    }
    assert.throws(() =>
      render(
        <MemoryRouter>
          <Probe />
        </MemoryRouter>,
      ),
    );
    cleanup();
  });
}
