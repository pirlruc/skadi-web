import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, render, screen } from "@testing-library/react";

import { open, press, Reply, until } from "../../test/app.tsx";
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

test("a change of page moves the focus to the content and says the title", async () => {
  const app = await open("/avisos", { "GET /me/notices": { unread: 0, items: [] } });
  assert.notEqual(document.activeElement, document.getElementById("content"));
  await press("Cofre, fechado");
  await until(() => assert.equal(document.activeElement, document.getElementById("content")));
  assert.equal(app.place(), "/cofre");
  const live = [...document.querySelectorAll("[aria-live]")];
  assert.equal(live.length, 2);
  assert.ok(live.some((region) => region.textContent?.includes("Cofre")));
});

test("an error is said in a region that was there before it", async () => {
  const app = await open("/avisos", {
    "GET /me/notices": new Reply(500, "down", "O servidor falhou."),
    "GET /me/notices/settings": new Reply(500, "down", "O servidor falhou."),
  });
  assert.ok(app);
  const regions = [...document.querySelectorAll('[aria-live="assertive"]')];
  assert.equal(regions[0]?.textContent, "O servidor falhou.");
  assert.equal(document.querySelector('[role="alert"]'), null);
});
