import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const ORIGIN = "https://skadi.example";

/** Run the worker with fake caches and a fake network. */
function start(
  network: (url: string) => Promise<Response>,
  windows: { focus: () => void; navigate: (path: string) => void }[] = [],
) {
  const stored = new Map<string, Response>();
  const names = new Set(["skadi-old"]);
  const shown: { body: string }[] = [];
  const opened: string[] = [];
  const urlOf = (request: string | { url: string }) =>
    new URL(typeof request === "string" ? request : request.url, ORIGIN).pathname;
  const cache = {
    match: async (request: string | { url: string }) => stored.get(urlOf(request)),
    addAll: async (files: string[]) =>
      files.forEach((file) => stored.set(file, new Response(`cached ${file}`))),
    put: async (request: { url: string }, answer: Response) =>
      void stored.set(urlOf(request), answer),
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const context = {
    URL,
    Response,
    VERSION: "new",
    FILES: ["/", "/theme.js"],
    fetch: (request: string | { url: string }) => network(urlOf(request)),
    caches: {
      open: async (name: string) => (names.add(name), cache),
      keys: async () => [...names],
      delete: async (name: string) => names.delete(name),
      match: async (request: string | { url: string }) => stored.get(urlOf(request)),
    },
    self: {
      location: { origin: ORIGIN },
      addEventListener: (name: string, listener: (event: unknown) => void) =>
        listeners.set(name, listener),
      skipWaiting: () => undefined,
      clients: {
        claim: async () => undefined,
        matchAll: async () => windows,
        openWindow: async (path: string) => void opened.push(path),
      },
      registration: {
        showNotification: async (_title: string, options: { body: string }) =>
          void shown.push(options),
      },
    },
  };
  runInNewContext(readFileSync("pwa/sw.js", "utf8"), context);
  const send = async (name: string, event: object = {}) => {
    let work: Promise<unknown> | undefined;
    listeners.get(name)!({
      ...event,
      waitUntil: (promise: Promise<unknown>) => (work = promise),
      respondWith: (promise: Promise<unknown>) => (work = promise),
    });
    return work;
  };
  const ask = (path: string, options: object = {}) =>
    send("fetch", {
      request: { url: new URL(path, ORIGIN).href, method: "GET", mode: "cors", ...options },
    }) as Promise<Response | undefined>;
  return { send, ask, stored, names, shown, opened };
}

const offline = () => Promise.reject(new TypeError("offline"));

test("the app opens without a connection, and old caches go", async () => {
  const worker = start(offline);
  await worker.send("install");
  await worker.send("activate");
  assert.deepEqual([...worker.names].sort(), ["skadi-meta", "skadi-new"]);
  const page = await worker.ask("/equipas/1", { mode: "navigate" });
  assert.equal(await page!.text(), "cached /");
});

test("the cache of the version before stays, so a page that is open can load its parts", async () => {
  const worker = start(offline);
  worker.stored.set("/current", new Response("skadi-old"));
  await worker.send("install");
  await worker.send("activate");
  assert.deepEqual([...worker.names].sort(), ["skadi-meta", "skadi-new", "skadi-old"]);
  assert.equal(await worker.stored.get("/current")!.text(), "skadi-new");
});

test("answers of the API never reach a cache", async () => {
  const worker = start(async () => new Response("private"));
  await worker.send("install");
  for (const path of ["/api/v1/me/vault", "/api/v1/teams"]) {
    assert.equal(await worker.ask(path), undefined);
    assert.equal(await worker.ask(path, { mode: "navigate" }), undefined);
  }
  assert.equal(await worker.ask("/assets/a.js", { method: "POST" }), undefined);
  assert.equal(await worker.ask("https://tile.openstreetmap.org/1/1/1.png"), undefined);
  assert.equal(await worker.ask("/other.txt"), undefined);
  assert.deepEqual([...worker.stored.keys()], ["/", "/theme.js"]);
});

test("a part of the app is kept after its first use, but not an error", async () => {
  let calls = 0;
  const worker = start(
    async (url) => ((calls += 1), new Response("new", { status: url.includes("bad") ? 404 : 200 })),
  );
  await worker.ask("/assets/a.js");
  await worker.ask("/assets/a.js");
  await worker.ask("/assets/bad.js");
  assert.equal(calls, 2);
  assert.deepEqual([...worker.stored.keys()], ["/assets/a.js"]);
});

test("a push shows the newest notice, or a plain text", async () => {
  const worker = start(async () =>
    Response.json({
      items: [
        { text: "Lido", read: true },
        { text: "Novo aviso", read: false },
      ],
    }),
  );
  await worker.send("push");
  const alone = start(offline);
  await alone.send("push");
  assert.deepEqual(
    [worker.shown[0]!.body, alone.shown[0]!.body],
    ["Novo aviso", "Há novidades na tua equipa."],
  );
});

test("a notification opens the notices", async () => {
  const went: string[] = [];
  const notification = { close: () => undefined };
  await start(offline, [
    { focus: () => went.push("focus"), navigate: (path) => went.push(path) },
  ]).send("notificationclick", { notification });
  const closed = start(offline);
  await closed.send("notificationclick", { notification });
  assert.deepEqual([went, closed.opened], [["focus", "/avisos"], ["/avisos"]]);
});
