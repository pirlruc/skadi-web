/** A client of the API that answers from a table, for tests of logic that has no page. */

import type { Api } from "../api/client.ts";

/** An answer that is an error. */
export interface Failed {
  status: number;
  code: string;
  title: string;
}

type Answer = unknown | Failed | ((init: { body?: unknown; params?: unknown }) => unknown);

/** What a test needs to see: each call with its body. */
export interface FakeApi {
  api: Api;
  calls: { name: string; body: unknown }[];
  /** The bodies that were sent to one route, such as `POST /api/v1/teams/{team_id}/key`. */
  sent: (name: string) => unknown[];
}

const isFailed = (value: unknown): value is Failed =>
  typeof value === "object" && value !== null && "status" in value && "code" in value;

/** Build the client. A route that is not in the table answers 404. */
export function fakeApi(table: Record<string, Answer>): FakeApi {
  const calls: FakeApi["calls"] = [];
  const method =
    (name: string) =>
    async (path: string, init: { body?: unknown } = {}) => {
      const route = `${name} ${path}`;
      calls.push({ name: route, body: init.body });
      const found = table[route];
      const value = typeof found === "function" ? (found as (i: unknown) => unknown)(init) : found;
      if (!(route in table) || isFailed(value)) {
        const error = isFailed(value) ? value : { status: 404, code: "not_found", title: route };
        return { error, response: { ok: false, status: error.status } };
      }
      return { data: value, response: { ok: true, status: 200 } };
    };
  const api = { GET: method("GET"), POST: method("POST"), PUT: method("PUT") } as unknown as Api;
  return {
    api,
    calls,
    sent: (name) => calls.filter((call) => call.name === name).map((call) => call.body),
  };
}
