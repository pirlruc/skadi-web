import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import { open, press } from "./test/app.tsx";
import { applyTheme, nextTheme, readTheme, saveTheme } from "./theme.ts";

/** A system setting that the test can change. */
function fakeView(dark: boolean) {
  const query = new window.EventTarget() as EventTarget & { matches: boolean };
  query.matches = dark;
  return {
    view: { document: window.document, matchMedia: () => query as unknown as MediaQueryList },
    set(next: boolean) {
      query.matches = next;
      query.dispatchEvent(new window.Event("change"));
    },
  };
}

const isDark = () => document.documentElement.classList.contains("dark");

test("the choice is stored, and anything unknown means the system", () => {
  saveTheme(window.localStorage, "dark");
  assert.equal(readTheme(window.localStorage), "dark");
  saveTheme(window.localStorage, "system");
  assert.equal(window.localStorage.getItem("skadi.tema"), null);
  window.localStorage.setItem("skadi.tema", "purple");
  assert.equal(readTheme(window.localStorage), "system");
  window.localStorage.clear();
  assert.deepEqual(
    [nextTheme("system"), nextTheme("light"), nextTheme("dark")],
    ["light", "dark", "system"],
  );
});

test("the system theme is followed until it is replaced", () => {
  const system = fakeView(true);
  const stop = applyTheme("system", system.view);
  assert.equal(isDark(), true);
  system.set(false);
  assert.equal(isDark(), false);
  stop();
  system.set(true);
  assert.equal(isDark(), false);
  applyTheme("light", system.view)();
  assert.equal(isDark(), false);
});

test("the header button goes through the three themes", async () => {
  await open("/entrar");
  const labels: (string | null)[] = [];
  for (let index = 0; index < 3; index += 1) {
    await press(/Mudar de tema/);
    labels.push(screen.getByRole("button", { name: /Mudar de tema/ }).getAttribute("title"));
    assert.equal(isDark(), index === 1);
  }
  assert.deepEqual(labels, ["Tema claro", "Tema escuro", "Tema do sistema"]);
});
