/** Read again after a 503 that says when to come back. */

/** How many times a read is repeated. */
const RETRIES = 2;
/** The longest wait that the app honours, in milliseconds. */
export const MAX_WAIT_MS = 5000;

/** The wait that `Retry-After` asks for, in milliseconds and capped, or null when it asks for none. */
export function waitOf(header: string | null, now: number): number | null {
  if (header === null || header.trim() === "") {
    return null;
  }
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now;
  return Number.isNaN(ms) ? null : Math.min(Math.max(ms, 0), MAX_WAIT_MS);
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Send a read. A 503 with `Retry-After` is sent again after the wait, up to `RETRIES` times. Writes are
 * never repeated, because the app cannot know whether the server did the work.
 */
export async function sendWithRetry(
  send: (request: Request) => Promise<Response>,
  request: Request,
  sleep: (ms: number) => Promise<void> = pause,
): Promise<Response> {
  const safe = request.method === "GET" || request.method === "HEAD";
  for (let attempt = 0; attempt < RETRIES && safe; attempt += 1) {
    const answer = await send(request.clone());
    const wait =
      answer.status === 503 ? waitOf(answer.headers.get("Retry-After"), Date.now()) : null;
    if (wait === null) {
      return answer;
    }
    await sleep(wait);
  }
  return send(request);
}
