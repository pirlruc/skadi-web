import assert from "node:assert/strict";
import test from "node:test";
import { screen } from "@testing-library/react";

import { fill, open, press, Reply, section, see, until } from "../../test/app.tsx";
import { ids, inDays, me, teamPath } from "../../test/data.ts";

const signedOut = new Reply(401, "unauthenticated");

test("somebody who is signed out signs in and gets back to the page", async () => {
  let account: unknown = signedOut;
  const app = await open("/conta?a=1", {
    "GET /auth/me": () => account,
    "POST /auth/login": ({ body }: { body: unknown }) => {
      if ((body as { password: string }).password === "errada") {
        return new Reply(
          401,
          "invalid_credentials",
          "O e-mail ou a palavra-passe não estão certos.",
        );
      }
      account = me();
      return { tokens: null };
    },
  });
  assert.equal(app.place(), `/entrar?from=${encodeURIComponent("/conta?a=1")}`);
  fill({ "E-mail": "ana@example.org", "Palavra-passe": "errada" });
  await press("Entrar");
  await see("O e-mail ou a palavra-passe não estão certos.");
  fill({ "Palavra-passe": "três palavras soltas" });
  await press("Entrar");
  await see("ana@example.org");
  assert.equal(app.place(), "/conta?a=1");
});

test("a new account gets a mail", async () => {
  const app = await open("/criar-conta", { "POST /auth/register": undefined });
  fill({
    "E-mail": "ana@example.org",
    "Nome na equipa": " Ana ",
    "Palavra-passe": "três palavras soltas",
  });
  await press("Criar conta");
  await see("Vê o teu e-mail.");
  assert.deepEqual(app.sent("POST /auth/register"), [
    { email: "ana@example.org", alias: "Ana", password: "três palavras soltas" },
  ]);
});

test("links in mails send the token of the fragment once", async () => {
  const app = await open("/confirmar#abc", { "POST /auth/verify": undefined });
  await see("O teu endereço está confirmado.");
  assert.deepEqual(app.sent("POST /auth/verify"), [{ token: "abc" }]);
  await open("/confirmar#old", {
    "POST /auth/verify": new Reply(400, "invalid_link", "Esta ligação já não é válida."),
  });
  await see("Esta ligação já não é válida.");
});

test("a forgotten password", async () => {
  await open("/recuperar", { "POST /auth/password/forgot": undefined });
  fill({ "E-mail": "ana@example.org" });
  await press("Enviar ligação");
  await see(/a ligação já vai a caminho/);
  const app = await open("/nova-palavra-passe#abc", { "POST /auth/password/reset": undefined });
  fill({ "Palavra-passe": "três palavras soltas" });
  await press("Guardar");
  await see(/A palavra-passe mudou/);
  assert.deepEqual(app.sent("POST /auth/password/reset"), [
    { token: "abc", password: "três palavras soltas" },
  ]);
});

const invitation = { team: "Lebres", email: "rui@example.org", role: "athlete" };

test("an invitation for somebody without an account", async () => {
  const app = await open("/convite#abc", {
    "GET /auth/me": signedOut,
    "POST /invitations/preview": { ...invitation, role: "admin" },
    "POST /invitations/register": undefined,
  });
  await see(/administrar a equipa/);
  fill({ "Nome na equipa": "Rui", "Palavra-passe": "três palavras soltas" });
  await press("Criar conta e aceitar");
  await see(/já fazes parte da equipa Lebres/);
  assert.deepEqual(app.sent("POST /invitations/register"), [
    { token: "abc", alias: "Rui", password: "três palavras soltas" },
  ]);
});

test("an invitation for a known account", async () => {
  const app = await open("/convite#abc", {
    "POST /invitations/preview": invitation,
    "POST /invitations/accept": { id: ids.team, name: "Lebres", role: "athlete" },
  });
  await press("Aceitar convite");
  assert.equal(app.place(), teamPath);
});

test("the account page changes names, password, and devices", async () => {
  const session = {
    id: ids.other,
    device: "",
    client: "web",
    created_at: inDays(-3),
    last_seen_at: inDays(-1),
    current: false,
  };
  const app = await open("/conta", {
    "GET /auth/sessions": [
      session,
      { ...session, id: ids.rui, client: "mobile" },
      { ...session, id: ids.ana, device: "Firefox", current: true },
    ],
    "PATCH /auth/me": me(),
    "PUT /me/result-names": undefined,
    "POST /auth/password/change": undefined,
    [`DELETE /auth/sessions/${ids.other}`]: undefined,
  });
  fill({ "Nome na equipa": "Aninhas" });
  await press("Guardar nome");
  fill({ "Um nome por linha": "Ana Silva\n\n A. Silva" });
  await press("Guardar nomes");
  fill(
    { "Palavra-passe atual": "a antiga", "Palavra-passe": "três palavras soltas" },
    section("Palavra-passe"),
  );
  await press("Mudar palavra-passe");
  await see("A palavra-passe mudou.");
  await see("Telemóvel");
  fireFirst("Terminar sessão");
  assert.deepEqual(app.sent("PATCH /auth/me"), [{ alias: "Aninhas" }]);
  assert.deepEqual(app.sent("PUT /me/result-names"), [{ names: ["Ana Silva", "A. Silva"] }]);
});

function fireFirst(name: string): void {
  screen.getAllByRole("button", { name })[0]?.click();
}

test("leaving and deleting the account", async () => {
  let account: unknown = me();
  const gone = () => {
    account = signedOut;
  };
  const routes = {
    "GET /auth/me": () => account,
    "POST /auth/logout": gone,
    "POST /auth/me/delete": gone,
  };
  const app = await open("/conta", routes);
  await press("Sair");
  await until(() => assert.ok(app.place().startsWith("/entrar")));
  account = me();
  const again = await open("/conta", routes);
  await press("Apagar a conta");
  fill({ "Palavra-passe": "três palavras soltas" }, section("Apagar a conta"));
  await press("Apagar para sempre");
  await until(() => assert.ok(again.place().startsWith("/entrar")));
});

test("the first page without a team creates one", async () => {
  const account = { ...me(), teams: [] as ReturnType<typeof me>["teams"] };
  const create = () => {
    account.teams = me("admin").teams;
    return { id: ids.team, name: "Lebres", role: "admin" };
  };
  const app = await open("/", { "GET /auth/me": () => ({ ...account }), "POST /teams": create });
  await see("Olá, Ana");
  fill({ "Nome da equipa": "Lebres" });
  await press("Criar equipa");
  assert.equal(app.place(), `${teamPath}/membros`);
});

test("the first page lists several teams, and opens the only one", async () => {
  const [team] = me().teams;
  await open("/", {
    "GET /auth/me": { ...me(), teams: [team, { ...team, id: ids.other, name: "Tartarugas" }] },
    "GET /me/questions": [{ id: ids.other }],
  });
  await see("Tartarugas");
  await see(/Uma equipa pediu/);
  const app = await open("/");
  // The redirect to the only team waits for /auth/me, so it can land after open() returns.
  await until(() => assert.equal(app.place(), teamPath));
});

test("unknown pages and a server without an answer", async () => {
  await open("/nada");
  await see("Página não encontrada");
  await open("/conta", { "GET /auth/me": () => Promise.reject(new Error("down")) });
  await see(/Sem ligação ao servidor/);
  await press("Tentar outra vez");
  await see(/Sem ligação ao servidor/);
});

test("an answer 401 on any page sends the person to sign in, and back afterwards", async () => {
  let account: unknown = me();
  const app = await open("/avisos", {
    "GET /auth/me": () => account,
    "GET /me/notices": () => {
      account = signedOut;
      return new Reply(401, "unauthorized", "A sessão acabou.");
    },
  });
  await until(() => assert.equal(app.place(), `/entrar?from=${encodeURIComponent("/avisos")}`));
  for (const evil of ["//evil.example", "/\\evil.example", "https://evil.example"]) {
    let signedIn = false;
    const other = await open(`/entrar?from=${encodeURIComponent(evil)}`, {
      "GET /auth/me": () => (signedIn ? me() : signedOut),
      "POST /auth/login": () => ((signedIn = true), { tokens: null }),
    });
    fill({ "E-mail": "ana@example.org", "Palavra-passe": "três palavras soltas" });
    await press("Entrar");
    await until(() => assert.ok(!other.place().startsWith("/entrar")));
    assert.ok(!other.place().includes("evil"), other.place());
  }
});
