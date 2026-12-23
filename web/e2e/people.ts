/** What people do in more than one test, and the values that must never reach the server. */

import {
  expect,
  type APIRequestContext,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

import { watched } from "./fixtures.ts";

const MAIL = process.env.MAIL_URL ?? "http://127.0.0.1:8025";
export const PASSWORD = "tres palavras soltas";
export const PASSPHRASE = "uma frase so do cofre";

/** Marked values. `scripts/e2e.sh` looks for them in everything that the server keeps. */
export const MARKED = {
  name: "Zulmira Marcador Quintanilha",
  birth: "1987-03-29",
  document: "98765432ZX1",
  tax: "259876542",
  phone: "+351937654821",
  emergency: "Hermenegilda 918273645",
  license: "FPA-MARCA-77123",
  meal: "marcador sem lactose",
} as const;

interface Found {
  messages: { ID: string; Created: string; To: { Address: string }[] }[];
}

/** Wait for a mail to an address, and return the address of the page that it links to. */
export async function linkFor(
  request: APIRequestContext,
  email: string,
  page: string,
): Promise<string> {
  let link = "";
  await expect(async () => {
    const found = (await (
      await request.get(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    ).json()) as Found;
    for (const message of found.messages) {
      const { Text } = (await (
        await request.get(`${MAIL}/api/v1/message/${message.ID}`)
      ).json()) as { Text: string };
      const start = Text.indexOf(`/${page}#`);
      link ||= start < 0 ? "" : (Text.slice(start).split(/\s/, 1)[0] ?? "");
    }
    expect(link).not.toBe("");
  }).toPass({ timeout: 30_000 });
  return link;
}

export const section = (page: Page, name: string): Locator =>
  page.getByRole("region", { name, exact: true });
export const press = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole("button", { name, exact: typeof name === "string" }).click();

/** Open a page of its own, with nothing from another person. */
export async function person(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  return watched(page);
}

export async function signIn(page: Page, email: string): Promise<void> {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await press(page, "Entrar");
  await expect(page.getByRole("link", { name: "Conta", exact: true })).toBeVisible();
}

/** Create an account, confirm the address, and sign in. */
export async function signUp(page: Page, email: string, alias: string): Promise<void> {
  await page.goto("/criar-conta");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Nome na equipa").fill(alias);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await press(page, "Criar conta");
  await expect(page.getByText("Vê o teu e-mail.", { exact: true })).toBeVisible();
  await page.goto(await linkFor(page.request, email, "confirmar"));
  await expect(
    page.locator("#content").getByText("O teu endereço está confirmado.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Entrar" }).click();
  await signIn(page, email);
}

export async function createVault(page: Page): Promise<void> {
  await page.goto("/cofre");
  const create = section(page, "Criar o cofre");
  await create.getByLabel("Frase-passe nova").fill(PASSPHRASE);
  await create.getByLabel("Repete a frase-passe").fill(PASSPHRASE);
  await create.getByLabel(/Percebo que ninguém/).check();
  await press(create, "Criar cofre");
  await expect(section(page, "Dados de inscrição")).toBeVisible();
}

/** Open the vault if a reload closed it. */
export async function unlock(page: Page): Promise<void> {
  const locked = section(page, "Abrir o cofre");
  await locked.getByLabel("Frase-passe do cofre").fill(PASSPHRASE);
  await press(locked, "Abrir");
  await expect(locked).toBeHidden();
}

export async function fillVault(page: Page): Promise<void> {
  const data = section(page, "Dados de inscrição");
  await data.getByLabel("Nome completo").fill(MARKED.name);
  await data.getByLabel("Data de nascimento").fill(MARKED.birth);
  await data.getByLabel("Género").selectOption("F");
  await data.getByLabel("Nacionalidade").fill("PT");
  await data.getByLabel("Cartão de Cidadão ou BI").fill(MARKED.document);
  await data.getByLabel("NIF").fill(MARKED.tax);
  await data.getByLabel("Telemóvel").fill(MARKED.phone);
  await data.getByLabel("Contacto de emergência").fill(MARKED.emergency);
  await data.getByLabel("Tamanho da t-shirt").selectOption("M");
  await data.getByLabel("Licença FPA ou ATRP").fill(MARKED.license);
  await data.getByLabel("Refeição").fill(MARKED.meal);
  await press(data, "Guardar");
  await expect(data.getByText("Dados guardados.")).toBeVisible();
}

/** Create a team with a base and a key. Return the address of its pages. */
export async function createTeam(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await page.getByLabel("Nome da equipa").fill(name);
  await press(page, "Criar equipa");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const home = new URL(page.url()).pathname.replace("/membros", "");
  const key = section(page, "Chave da equipa");
  await unlock(page);
  await press(key, "Criar chave da equipa");
  await expect(key.getByText("Pode abrir dados")).toBeVisible();
  return home;
}

export async function invite(page: Page, home: string, email: string): Promise<void> {
  await page.goto(`${home}/membros`);
  const invitations = section(page, "Convites");
  await invitations.getByLabel("E-mail").fill(email);
  await press(invitations, "Convidar");
  await expect(invitations.getByText("O convite já vai a caminho.")).toBeVisible();
}

/** Create an account with an invitation, and sign in. */
export async function join(page: Page, email: string, alias: string): Promise<void> {
  await page.goto(await linkFor(page.request, email, "convite"));
  await page.getByLabel("Nome na equipa").fill(alias);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await press(page, "Criar conta e aceitar");
  await page.getByRole("link", { name: "Entrar", exact: true }).click();
  await signIn(page, email);
}

/** Open a panel that starts closed on a phone. */
export async function unfold(page: Page, title: string): Promise<void> {
  const panel = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: title }) });
  if ((await panel.getAttribute("open")) === null) {
    await panel.locator("summary").click();
  }
}

/** Find a race in the list and add it to the season. Return the address of its page. */
export async function choose(page: Page, home: string, race: string): Promise<string> {
  await page.goto(`${home}/descobrir`);
  await unfold(page, "Filtros");
  await page.getByLabel("Procurar").fill(race);
  await page.getByRole("link", { name: race }).click();
  await expect(page.getByRole("heading", { level: 1, name: race })).toBeVisible();
  const terms = section(page, "Decisão da equipa");
  await press(terms, "Juntar à época");
  await expect(terms.getByRole("button", { name: "Tirar da época" })).toBeVisible();
  return new URL(page.url()).pathname;
}
