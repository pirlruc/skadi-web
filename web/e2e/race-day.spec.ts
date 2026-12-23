/** One race from the ranking to the enrollment, with both ways to share data. */

import { readFileSync } from "node:fs";

import { type Page } from "@playwright/test";

import { expect, test } from "./fixtures.ts";

import {
  choose,
  createTeam,
  createVault,
  fillVault,
  invite,
  join,
  MARKED,
  person,
  press,
  section,
  signUp,
  unfold,
  unlock,
} from "./people.ts";

const TRAIL = "Trail da Serra Alta";
const ROAD = "Corrida do Rio";

async function pickAll(page: Page): Promise<void> {
  await page.getByLabel("Escolher todos").check();
}

test("a team takes a race from the ranking to the enrollment", async ({ browser }, { project }) => {
  const tag = `${project.name}-${Date.now()}`;
  const admin = await person(browser);
  const athlete = await person(browser);

  await signUp(admin, `admin-${tag}@example.org`, "Ana");
  await createVault(admin);
  const home = await createTeam(admin, `Equipa ${project.name}`);

  await test.step("the ranking explains its order and follows the sliders", async () => {
    await admin.goto(`${home}/descobrir`);
    const races = admin.getByRole("heading", { level: 3 });
    await expect(races.first()).toBeVisible();
    await expect(admin.getByRole("status")).toContainText("provas");
    await unfold(admin, "E se…?");
    const slider = admin.getByRole("slider").first();
    const before = await slider.inputValue();
    await slider.press("End");
    await expect(slider).not.toHaveValue(before);
    await expect(races.first()).toBeVisible();
  });

  const trail = await choose(admin, home, TRAIL);
  const road = await choose(admin, home, ROAD);
  await invite(admin, home, `atleta-${tag}@example.org`);

  await test.step("the athlete shares at sign-up", async () => {
    await join(athlete, `atleta-${tag}@example.org`, "Zé");
    await createVault(athlete);
    await fillVault(athlete);
    await athlete.getByRole("radio", { name: /Aprovar quando me inscrevo/ }).click();
    await expect(athlete.getByRole("radio", { name: /Aprovar quando me inscrevo/ })).toBeChecked();
    await athlete.goto("/cofre");
    await unlock(athlete);
    await athlete.getByRole("link", { name: "Skadi" }).click();
    await athlete.getByRole("link", { name: TRAIL }).click();
    const signup = section(athlete, "Inscrição");
    await expect(signup.getByLabel("Partilhar já os dados para a inscrição")).toBeChecked();
    await expect(signup.getByText("Impressão da chave da equipa")).toBeVisible();
    await press(signup, "Quero ir");
    await expect(
      section(athlete, "A tua inscrição").getByText(/A equipa já pode abrir os teus dados/),
    ).toBeVisible();
  });

  await test.step("the admin opens and exports the data on the device", async () => {
    await admin.goto(`${trail}/inscricoes`);
    const shared = section(admin, "Dados partilhados");
    await unlock(admin);
    await press(shared, "Abrir dados");
    const table = shared.getByRole("region", { name: "Tabela de dados" });
    for (const value of [
      MARKED.name,
      MARKED.document,
      MARKED.tax,
      MARKED.phone,
      MARKED.emergency,
      MARKED.license,
    ]) {
      await expect(table.getByRole("cell", { name: value })).toBeVisible();
    }
    const waiting = admin.waitForEvent("download");
    await press(shared, "Exportar CSV");
    const file = await (await waiting).path();
    const text = readFileSync(file, "utf8");
    expect(text).toContain(MARKED.name);
    expect(text).toContain(MARKED.document);
    const sheet = admin.waitForEvent("download");
    await press(shared, "Exportar XLSX");
    expect((await sheet).suggestedFilename()).toBe("inscricoes.xlsx");
  });

  await test.step("the shared data is deleted when the enrollment is done", async () => {
    await pickAll(admin);
    await press(admin, /^Aprovar \(1\)/);
    await press(admin, /^Marcar como inscritos \(1\)/);
    await expect(section(admin, "Dados partilhados")).toBeHidden();
    await athlete.goto("/cofre/partilhas");
    await expect(
      athlete.locator("#content").getByText("Não estás a partilhar dados"),
    ).toBeVisible();
  });

  await test.step("the athlete answers a question, and takes the data back", async () => {
    await athlete.goto(road);
    await press(section(athlete, "Inscrição"), "Quero ir");
    await expect(
      athlete.locator("#content").getByText("A equipa ainda não tem os teus dados"),
    ).toBeVisible();
    await admin.goto(`${road}/inscricoes`);
    await pickAll(admin);
    await press(admin, /^Pedir a /);
    await expect(admin.locator("#content").getByText("Pedido enviado.")).toBeVisible();
    await athlete.goto("/cofre/partilhas");
    await unlock(athlete);
    await press(athlete, "Partilhar estes campos");
    await expect(athlete.locator("#content").getByText("Ainda não aberto")).toBeVisible();
    await press(athlete, "Retirar");
    await expect(
      athlete.locator("#content").getByText("Não estás a partilhar dados"),
    ).toBeVisible();
    await admin.reload();
    await expect(admin.locator("#content").getByText("Sem dados")).toBeVisible();
  });

  await test.step("the athlete sees every access in a log that checks out", async () => {
    await athlete.getByRole("link", { name: "Registo de acessos" }).click();
    await expect(
      athlete
        .locator("#content")
        .getByText("O registo está completo e as assinaturas estão certas."),
    ).toBeVisible();
    for (const line of [
      "Ana: abriu os teus dados",
      "Ana: exportou os teus dados para um ficheiro",
      "a partilha foi retirada",
    ]) {
      await expect(athlete.locator("#content").getByText(line).first()).toBeVisible();
    }
  });
});
