/**
 * Every browser test runs through this `test`. It fails a test on a console error, an uncaught
 * page error, or a failed request, and it answers map tiles itself, so no test reaches the
 * network (NODE-TEST-006, WEB-TEST-002). A CSP violation is a console error, so a blocked inline
 * style fails the test too.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

export { expect };

const TILE_HOST = "https://tile.openstreetmap.org/";
// A transparent 1x1 PNG.
const TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
// A navigation cancels the requests of the page it leaves. That is not a failure of the page.
const LEFT_BEHIND = "net::ERR_ABORTED";

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The answers that a test causes on purpose: a wrong password, a link that was used, a missing page. */
const ANSWERED = /status of 40[0-9]/;

interface Options {
  /** Console errors that this test causes on purpose, such as a refused key. */
  expectedErrors: readonly RegExp[];
}

interface Fixtures {
  /** The tile requests the page made. */
  tiles: string[];
  watchPage: undefined;
}

/** Watch a page of a context that the test opened itself. */
export function watch(page: Page, allowed: readonly RegExp[], problems: string[]): void {
  page.on("console", (message) => {
    const said = `${message.text()} ${message.location().url}`;
    if (message.type() === "error" && !allowed.some((pattern) => pattern.test(said))) {
      problems.push(`console: ${said}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "";
    if (reason !== LEFT_BEHIND) {
      problems.push(`request failed: ${request.method()} ${request.url()} ${reason}`);
    }
  });
}

export async function answerTiles(page: Page, asked: string[]): Promise<void> {
  await page.route(`${TILE_HOST}**`, async (route) => {
    asked.push(route.request().url());
    await route.fulfill({ status: 200, contentType: "image/png", body: TILE });
  });
}

/** What the pages that a test opened by itself (`person`) went wrong with. */
const opened: string[] = [];

/** Open the page of one more person, watched like the page of the test. */
export async function watched(page: Page): Promise<Page> {
  await answerTiles(page, []);
  watch(page, [ANSWERED], opened);
  return page;
}

export const test = base.extend<Options & Fixtures>({
  expectedErrors: [[], { option: true }],
  tiles: async ({ page }, provide) => {
    const asked: string[] = [];
    await answerTiles(page, asked);
    await provide(asked);
  },
  watchPage: [
    async ({ page, tiles, expectedErrors }, provide) => {
      void tiles;
      const problems: string[] = [];
      opened.length = 0;
      watch(page, [ANSWERED, ...expectedErrors], problems);
      await provide(undefined);
      problems.push(...opened);
      expect(problems, "the page logged errors or lost requests").toEqual([]);
    },
    { auto: true },
  ],
});

/** WCAG 2.2 AA, every impact. */
export async function expectAccessible(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    violations.map(
      ({ id, impact, nodes }) =>
        `${id} (${impact}): ${nodes.map((node) => `${node.target.join(" ")} ${node.html.slice(0, 60)} ${JSON.stringify(node.any.map((c) => c.message))}`).join(", ")}`,
    ),
    `a11y violations on ${where}`,
  ).toEqual([]);
}

/** Press Tab until `selector` has the focus. Only the keyboard moves. */
export async function tabTo(page: Page, selector: string, limit = 120): Promise<void> {
  for (let step = 0; step < limit; step += 1) {
    await page.keyboard.press("Tab");
    const there = await page.evaluate(
      (wanted) => document.activeElement?.matches(wanted) === true,
      selector,
    );
    if (there) {
      return;
    }
  }
  throw new Error(`Tab never reached ${selector}`);
}
