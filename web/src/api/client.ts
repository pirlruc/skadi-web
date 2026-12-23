/** The typed client of skadi-api, and errors that people can read. */

import createClient from "openapi-fetch";

import { sendWithRetry } from "./retry.ts";
import type { components, paths } from "./schema.d.ts";

export type Schemas = components["schemas"];

/** An answer of the API that is not a success. The title is Portuguese text for people. */
export class Problem extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, title: string) {
    super(title);
    this.status = status;
    this.code = code;
  }
}

const OFFLINE = new Problem(
  0,
  "offline",
  "Sem ligação ao servidor. Tenta outra vez daqui a pouco.",
);

function readProblem(status: number, body: unknown): Problem {
  const { code, title } = (body ?? {}) as { code?: unknown; title?: unknown };
  if (typeof code === "string" && typeof title === "string") {
    return new Problem(status, code, title);
  }
  return new Problem(
    status,
    "unexpected",
    "O servidor não respondeu como esperado. Tenta outra vez.",
  );
}

/** Wait for an answer, and turn every failure into a `Problem`. */
export async function ask<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const answer = await call.catch(() => {
    throw OFFLINE;
  });
  if (!answer.response.ok) {
    throw readProblem(answer.response.status, answer.error);
  }
  return answer.data as T;
}

/** Wait for an answer, and return it with its headers, for the lists that are read a page at a time. */
export async function askPage<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<{ data: T; response: Response }> {
  const answer = await call.catch(() => {
    throw OFFLINE;
  });
  if (!answer.response.ok) {
    throw readProblem(answer.response.status, answer.error);
  }
  return { data: answer.data as T, response: answer.response };
}

/**
 * Create the client. Writes carry the CSRF token of the session. A read that meets a 503 with
 * `Retry-After` is repeated a few times (`sleep` is for tests).
 */
export function createApi(
  baseUrl: string,
  fetchImpl?: typeof fetch,
  sleep?: (ms: number) => Promise<void>,
) {
  let csrf = "";
  const client = createClient<paths>({
    baseUrl,
    fetch: (request: Request) =>
      sendWithRetry((sent) => (fetchImpl ?? globalThis.fetch)(sent), request, sleep),
  });
  client.use({
    onRequest({ request }) {
      if (csrf && request.method !== "GET") {
        request.headers.set("X-CSRF-Token", csrf);
      }
      return request;
    },
  });
  return Object.assign(client, {
    /** Remember the token of the current session. */
    trust(token: string) {
      csrf = token;
    },
  });
}

export type Api = ReturnType<typeof createApi>;
