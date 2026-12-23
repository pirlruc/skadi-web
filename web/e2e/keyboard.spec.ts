/** WCAG 2.1.1: a flow that works with Tab and Enter alone. */

import { expect, tabTo, test } from "./fixtures.ts";

test("the sign-in form is reached and sent with the keyboard only", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();

  await tabTo(page, "input[type=email]");
  await page.keyboard.type("ninguem@example.org");
  await tabTo(page, "input[type=password]");
  await page.keyboard.type("palavra errada");
  await tabTo(page, "button[type=submit]");
  await page.keyboard.press("Enter");

  await expect(
    page
      .getByRole("alert")
      .or(page.getByText(/não|inválid/i))
      .first(),
  ).toBeVisible();
  const focused = await page.evaluate(() => document.activeElement?.tagName ?? "");
  expect(focused).not.toBe("BODY");
});

test("a link to the other forms is reached with Tab and opened with Enter", async ({ page }) => {
  await page.goto("/entrar");
  await tabTo(page, "a[href='/criar-conta']");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/criar-conta$/);
  await expect(page.locator("#content")).toBeFocused();
});
