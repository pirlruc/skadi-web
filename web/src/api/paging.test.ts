import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient, type FetchQueryOptions } from "@tanstack/react-query";

import { createApi } from "./client.ts";
import { allPages, MAX_PAGES } from "./paging.ts";
import { reads } from "./queries.ts";
import { waitOf, MAX_WAIT_MS } from "./retry.ts";

const TEAM = "00000000-0000-4000-8000-000000000001";
const json = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
const card = (id: string) => ({ id });

/** A fetch that answers from a script, and remembers the addresses that it was asked for. */
function scripted(answers: (() => Response)[]) {
  const asked: string[] = [];
  const fetchImpl = (request: Request | string | URL): Promise<Response> => {
    asked.push(request instanceof Request ? request.url : String(request));
    const next = answers.shift();
    return Promise.resolve(next ? next() : json({ code: "x", title: "fim" }, {}, 500));
  };
  return { fetchImpl: fetchImpl as typeof fetch, asked };
}

/** Run a read as the app does, with no retry of its own and no cache between tests. */
const read = <T, K extends readonly unknown[]>(
  options: FetchQueryOptions<T, Error, T, K>,
): Promise<T> => new QueryClient().fetchQuery({ ...options, retry: false });

const noWait = () => Promise.resolve();

test("a race list of two pages returns every row, and asks for the second with the cursor", async () => {
  const { fetchImpl, asked } = scripted([
    () => json([card("a"), card("b")], { "X-Next-Cursor": "c2" }),
    () => json([card("c")]),
  ]);
  const api = createApi("http://x", fetchImpl, noWait);
  const rows = await read(reads(api).races(TEAM));
  assert.deepEqual(rows, [card("a"), card("b"), card("c")]);
  assert.equal(asked.length, 2);
  assert.match(asked[1] ?? "", /cursor=c2/);
});

test("a ranking of two pages keeps its settings and joins the rows", async () => {
  const { fetchImpl } = scripted([
    () => json({ scoring: { s: 1 }, items: [1, 2], next_cursor: "n" }),
    () => json({ scoring: { s: 1 }, items: [3], next_cursor: null }),
  ]);
  const api = createApi("http://x", fetchImpl, noWait);
  const ranking = await read(reads(api).ranking(TEAM));
  assert.deepEqual(ranking.items, [1, 2, 3]);
  assert.deepEqual(ranking.scoring, { s: 1 });
  assert.equal(ranking.next_cursor, null);
});

test("a cursor that comes back stops the read with an error", async () => {
  const page = () => Promise.resolve({ items: [1], next: "same", whole: null });
  await assert.rejects(allPages(page), { code: "cursor_repeats" });
});

test("a list of more pages than the cap is an error and not a short list", async () => {
  let count = 0;
  const page = () => {
    count += 1;
    return Promise.resolve({ items: [count], next: `c${count}`, whole: null });
  };
  await assert.rejects(allPages(page), { code: "too_many_pages" });
  assert.equal(count, MAX_PAGES);
  // A list that ends exactly at the cap is complete.
  let given = 0;
  const exact = () => {
    given += 1;
    return Promise.resolve({
      items: [given],
      next: given < MAX_PAGES ? `d${given}` : null,
      whole: null,
    });
  };
  assert.equal((await allPages(exact)).items.length, MAX_PAGES);
});

test("a 503 with Retry-After is read again, after the wait, and then succeeds", async () => {
  const waits: number[] = [];
  const { fetchImpl, asked } = scripted([
    () => json({ code: "busy", title: "ocupado" }, { "Retry-After": "2" }, 503),
    () => json({ code: "busy", title: "ocupado" }, { "Retry-After": "1" }, 503),
    () => json([card("a")]),
  ]);
  const api = createApi("http://x", fetchImpl, (ms) => {
    waits.push(ms);
    return Promise.resolve();
  });
  const rows = await read(reads(api).races(TEAM));
  assert.deepEqual(rows, [card("a")]);
  assert.equal(asked.length, 3);
  assert.deepEqual(waits, [2000, 1000]);
});

test("a 503 that keeps failing shows its error, and one without Retry-After is not repeated", async () => {
  const busy = () =>
    json({ code: "busy", title: "O servidor está ocupado." }, { "Retry-After": "0" }, 503);
  const forever = scripted([busy, busy, busy, busy]);
  await assert.rejects(read(reads(createApi("http://x", forever.fetchImpl, noWait)).races(TEAM)), {
    status: 503,
    code: "busy",
  });
  assert.equal(forever.asked.length, 3, "the read and two more tries");

  const once = scripted([() => json({ code: "busy", title: "ocupado" }, {}, 503), () => json([])]);
  await assert.rejects(read(reads(createApi("http://x", once.fetchImpl, noWait)).races(TEAM)), {
    status: 503,
  });
  assert.equal(once.asked.length, 1);
});

test("a write is never repeated after a 503", async () => {
  const { fetchImpl, asked } = scripted([
    () => json({ code: "busy", title: "ocupado" }, { "Retry-After": "0" }, 503),
    () => json({}),
  ]);
  const api = createApi("http://x", fetchImpl, noWait);
  const answer = await api.POST("/api/v1/auth/logout");
  assert.equal(answer.response.status, 503);
  assert.equal(asked.length, 1);
});

test("Retry-After is read as seconds or as a date, and capped", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  assert.equal(waitOf(null, now), null);
  assert.equal(waitOf("", now), null);
  assert.equal(waitOf("nonsense", now), null);
  assert.equal(waitOf("3", now), 3000);
  assert.equal(waitOf("600", now), MAX_WAIT_MS);
  assert.equal(waitOf("Thu, 01 Jan 2026 00:00:02 GMT", now), 2000);
  assert.equal(waitOf("Wed, 31 Dec 2025 00:00:00 GMT", now), 0);
});
