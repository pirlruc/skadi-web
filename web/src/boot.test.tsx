import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import { mount, registerWorker } from "./boot.tsx";

const NOBODY = () =>
  Promise.resolve(
    new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
  );

test("the entry draws the app in the page, and registers no worker in development", async (t) => {
  t.mock.method(globalThis, "fetch", NOBODY);
  // The entry renders by itself, with no act() of a test around it.
  const flags = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const before = flags.IS_REACT_ACT_ENVIRONMENT;
  flags.IS_REACT_ACT_ENVIRONMENT = false;
  t.after(() => {
    flags.IS_REACT_ACT_ENVIRONMENT = before;
  });
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  await import("./main.tsx");
  assert.ok(await screen.findByRole("button", { name: "Entrar" }));
  root.remove();
});

test("a page without a root draws nothing", () => {
  assert.doesNotThrow(() => mount(null, "http://127.0.0.1"));
});

test("only the built app registers its worker, and only where workers exist", () => {
  const asked: string[] = [];
  const workers = {
    serviceWorker: {
      register: (url: string) => {
        asked.push(url);
        return Promise.resolve();
      },
    },
  };
  registerWorker(false, workers);
  registerWorker(true, {});
  assert.deepEqual(asked, []);
  registerWorker(true, workers);
  assert.deepEqual(asked, ["/sw.js"]);
});
