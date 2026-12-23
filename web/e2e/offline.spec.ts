/** The app without a connection. */

import { expect, test } from "@playwright/test";

test("the app starts without a connection, and keeps no private answer", async ({
  page,
  context,
}) => {
  await page.goto("/entrar");
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("link", { name: "Skadi" })).toBeVisible();
  const kept = await page.evaluate(async () => {
    const requests = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    );
    return requests.flat().map(({ url }) => new URL(url).pathname);
  });
  expect(kept).toContain("/");
  expect(kept.filter((path) => path.startsWith("/api/"))).toEqual([]);
});
