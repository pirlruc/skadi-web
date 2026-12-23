import type { APIResponse } from "@playwright/test";

import { expect, test } from "./fixtures.ts";

// What every answer of the web image carries (WEB-SEC-001, WEB-SEC-002). The tests read the
// built nginx image, one request for each kind of location, because a nested block drops an
// inherited header.
const HEADERS: Record<string, string> = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; worker-src 'self'; manifest-src 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
};

function expectHardened(response: APIResponse, where: string, proxied = false): void {
  const headers = response.headers();
  for (const [name, wanted] of Object.entries(HEADERS)) {
    // The API sends a policy of its own, and the browser applies both. nginx adds its policy last.
    const found = headers[name] ?? "";
    const given = proxied ? found.split(", ") : [found];
    expect(given.at(-1), `${name} on ${where}: ${found}`).toBe(wanted);
  }
  expect(headers["server"] ?? "", `the server names no version on ${where}`).not.toMatch(/\d/);
}

test("the page, its assets, the worker, the API, and an unknown address carry the headers", async ({
  request,
}) => {
  const home = await request.get("/");
  expect(home.status()).toBe(200);
  expectHardened(home, "/");
  expect(home.headers()["cache-control"]).toBe("no-cache");

  const html = await home.text();
  const script = /\/assets\/[\w.-]+\.js/.exec(html)?.[0] ?? "";
  expect(script, "the page names a hashed script").not.toBe("");
  const asset = await request.get(script);
  expect(asset.status()).toBe(200);
  expectHardened(asset, script);

  const worker = await request.get("/sw.js");
  expect(worker.status()).toBe(200);
  expectHardened(worker, "/sw.js");
  expect(worker.headers()["cache-control"]).toBe("no-cache");

  const health = await request.get("/api/v1/health");
  expect(health.status()).toBe(200);
  expectHardened(health, "/api/v1/health", true);

  const unknown = await request.get("/no-such-page");
  expectHardened(unknown, "/no-such-page");
});

test("a missing asset is a 404 that names no version", async ({ request }) => {
  for (const path of ["/assets/no-such-file.js", "/assets/no-such-file.mjs"]) {
    const missing = await request.get(path);
    expect(missing.status()).toBe(404);
    expectHardened(missing, path);
    expect(await missing.text()).not.toMatch(/nginx\/\d/);
  }
});
