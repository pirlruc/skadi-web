import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { screen } from "@testing-library/react";

import type { Schemas } from "../../api/client.ts";
import { control, fill, open, press, Reply, see, settle, until } from "../../test/app.tsx";
import { ids, inDays, teamPath } from "../../test/data.ts";

const notice: Schemas["NoticeView"] = {
  id: ids.other,
  team_id: ids.team,
  race_id: ids.race,
  kind: "approved",
  text: "A tua inscrição foi aprovada.",
  created_at: inDays(-1),
  read: false,
};
const channels: Schemas["ChannelsView"] = {
  mail: true,
  push_key: "AAAA",
  browsers: 0,
  calendar_url: null,
};
const settings = "GET /me/notices/settings";

/** Give jsdom the parts of a browser that push needs. */
function browser(permission: NotificationPermission) {
  let held: { endpoint: string; unsubscribe: () => Promise<boolean> } | null = null;
  const asked: PushSubscriptionOptionsInit[] = [];
  const pushManager = {
    getSubscription: async () => held,
    subscribe: async (options: PushSubscriptionOptionsInit) => {
      asked.push(options);
      held = {
        endpoint: "https://fcm.googleapis.com/x",
        unsubscribe: async () => ((held = null), true),
      };
      return held;
    },
  };
  const registration = { pushManager };
  const serviceWorker = {
    ready: Promise.resolve(registration),
    getRegistration: async () => registration,
  };
  Object.defineProperty(navigator, "serviceWorker", { value: serviceWorker, configurable: true });
  Object.assign(window, {
    PushManager: class {},
    Notification: { requestPermission: async () => permission },
  });
  return asked;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  Reflect.deleteProperty(window, "PushManager");
});

test("notices lead to the race or to the shares, and can be marked as read", async () => {
  const items = [
    notice,
    {
      ...notice,
      id: ids.long,
      kind: "data_requested",
      text: "A equipa precisa dos teus dados.",
      read: true,
    },
  ];
  const app = await open("/avisos", {
    "GET /me/notices": { unread: 120, items },
    [settings]: channels,
    "POST /me/notices/read": undefined,
  });
  assert.equal(
    screen.getByRole("link", { name: /foi aprovada/ }).getAttribute("href"),
    `${teamPath}/provas/${ids.race}`,
  );
  assert.equal(
    screen.getByRole("link", { name: /precisa dos teus dados/ }).getAttribute("href"),
    "/cofre/partilhas",
  );
  assert.ok(screen.getByText("99+"));
  await press("Marcar tudo como lido");
  assert.deepEqual(app.sent("POST /me/notices/read"), [{ until: notice.created_at }]);
});

test("mail, and a browser without push", async () => {
  const app = await open("/avisos", {
    [settings]: channels,
    "PUT /me/notices/settings": new Reply(500, "x", "Falhou."),
  });
  await see("Sem avisos");
  await see(/No iPhone/);
  fill({ "Receber por e-mail": false });
  await see("Falhou.");
  assert.deepEqual(app.sent("PUT /me/notices/settings"), [{ mail: false }]);
});

test("push starts after permission and stops again", async () => {
  const asked = browser("granted");
  const app = await open("/avisos", {
    [settings]: channels,
    "POST /me/notices/browsers": undefined,
    "POST /me/notices/browsers/forget": undefined,
  });
  const name = "Notificações neste dispositivo";
  fill({ [name]: true });
  await until(() => assert.equal(control(name).checked, true));
  assert.equal(asked[0]!.userVisibleOnly, true);
  assert.deepEqual(app.sent("POST /me/notices/browsers"), [
    { address: "https://fcm.googleapis.com/x" },
  ]);
  fill({ [name]: false });
  await until(() => assert.equal(control(name).checked, false));
  assert.deepEqual(app.sent("POST /me/notices/browsers/forget"), [
    { address: "https://fcm.googleapis.com/x" },
  ]);
});

test("a refused permission explains itself", async () => {
  browser("denied");
  await open("/avisos", { [settings]: channels });
  fill({ "Notificações neste dispositivo": true });
  await see(/O navegador não deixa mostrar notificações/);
});

test("the calendar address is created, copied, changed, and switched off", async () => {
  let view = channels;
  const app = await open("/avisos", {
    [settings]: () => view,
    "POST /me/notices/calendar": () =>
      (view = { ...view, calendar_url: "https://example.invalid/api/v1/calendar/abc.ics" }),
    "DELETE /me/notices/calendar": () => {
      view = channels;
    },
  });
  await press("Criar endereço");
  await until(() => assert.match(control("Endereço do calendário").value, /abc\.ics$/));
  const copied: string[] = [];
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text: string) => void copied.push(text) },
    configurable: true,
  });
  await press("Copiar");
  await see("Copiado");
  assert.equal(copied.length, 1);
  await press("Trocar endereço");
  await press("Desligar");
  await settle();
  assert.ok(screen.getByRole("button", { name: "Criar endereço" }));
  assert.equal(app.sent("POST /me/notices/calendar").length, 2);
});

test("a notice of a kind that this app does not know yet shows its text and opens the race", async () => {
  const merged = {
    ...notice,
    kind: "race_merged",
    text: "Trail foi juntada a outra corrida igual.",
  };
  const app = await open("/avisos", {
    "GET /me/notices": { unread: 1, items: [merged] },
    [settings]: channels,
  });
  const link = (await see(merged.text)).closest("a");
  assert.equal(link?.getAttribute("href"), `${teamPath}/provas/${ids.race}`);
  assert.ok(app);
});
