import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, render, screen } from "@testing-library/react";

import { Crash } from "./Crash.tsx";

function Broken(): never {
  throw new Error("boom");
}

test("a page that fails shows a message, and another address gets a new try", (t) => {
  cleanup();
  t.mock.method(console, "error", () => undefined);
  const view = render(
    <Crash address="/a">
      <Broken />
    </Crash>,
  );
  assert.ok(screen.getByRole("button", { name: "Carregar outra vez" }));
  view.rerender(
    <Crash address="/b">
      <p>Tudo bem</p>
    </Crash>,
  );
  assert.ok(screen.getByText("Tudo bem"));
  cleanup();
});
