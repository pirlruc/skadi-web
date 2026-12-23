import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { pushAddress, pushExists, startPush, stopPush } from "../../push.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Input } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";

type View = Schemas["ChannelsView"];

/** Mail, notifications, and the calendar. No message holds personal data. */
export function Channels() {
  const { read } = useServices();
  const query = useQuery(read.channels());
  return (
    <Section title="Como queres saber">
      <Loaded query={query}>
        {(view) => (
          <div className="divide-y divide-line">
            <Mail view={view} />
            <Push view={view} />
            <Calendar view={view} />
          </div>
        )}
      </Loaded>
    </Section>
  );
}

function Mail({ view }: { view: View }) {
  const { api } = useServices();
  const save = useAction((mail: boolean) =>
    ask(api.PUT("/api/v1/me/notices/settings", { body: { mail } })),
  );
  return (
    <div className="pb-3">
      <Check
        label="Receber por e-mail"
        checked={view.mail}
        disabled={save.busy}
        onChange={(event) => save.act(event.target.checked)}
      />
      <Failure text={save.error} />
    </div>
  );
}

function Push({ view }: { view: View }) {
  const { api } = useServices();
  const address = useQuery({ queryKey: ["push-address"], queryFn: pushAddress });
  const change = useAction(async (on: boolean) => {
    if (on) {
      await ask(
        api.POST("/api/v1/me/notices/browsers", {
          body: { address: await startPush(view.push_key) },
        }),
      );
    } else {
      await ask(
        api.POST("/api/v1/me/notices/browsers/forget", { body: { address: address.data ?? "" } }),
      );
      await stopPush();
    }
  });
  return (
    <div className="py-3">
      {pushExists() ? (
        <Check
          label="Notificações neste dispositivo"
          checked={Boolean(address.data)}
          disabled={change.busy}
          onChange={(event) => change.act(event.target.checked)}
        />
      ) : (
        <p className="text-sm text-soft">
          Este navegador não mostra notificações. No iPhone, acrescenta primeiro a Skadi ao ecrã
          principal.
        </p>
      )}
      <Failure text={change.error} />
    </div>
  );
}

function Calendar({ view: { calendar_url: address } }: { view: View }) {
  const { api } = useServices();
  const [copied, setCopied] = useState(false);
  const create = useAction(() => ask(api.POST("/api/v1/me/notices/calendar")));
  const remove = useAction(() => ask(api.DELETE("/api/v1/me/notices/calendar")));
  const copy = useAction(
    () => navigator.clipboard.writeText(address ?? ""),
    () => setCopied(true),
  );
  return (
    <div className="space-y-3 pt-3">
      <p className="text-sm font-medium text-ink">Calendário</p>
      <p className="text-sm text-soft">
        Um endereço só teu, com as provas e os prazos, para a Google, a Apple ou o Outlook. Quem o
        tiver vê as tuas provas.
      </p>
      {address ? (
        <>
          <Input label="Endereço do calendário" readOnly value={address} />
          <div className="flex flex-wrap gap-2">
            <Action busy={copy.busy} onClick={() => copy.act()}>
              {copied ? "Copiado" : "Copiar"}
            </Action>
            <Action
              look="link"
              busy={create.busy}
              confirm="Criar um endereço novo? O atual deixa de funcionar."
              onClick={() => create.act()}
            >
              Trocar endereço
            </Action>
            <Action look="link" busy={remove.busy} onClick={() => remove.act()}>
              Desligar
            </Action>
          </div>
        </>
      ) : (
        <Action busy={create.busy} onClick={() => create.act()}>
          Criar endereço
        </Action>
      )}
      <Failure text={create.error || remove.error || copy.error} />
    </div>
  );
}
