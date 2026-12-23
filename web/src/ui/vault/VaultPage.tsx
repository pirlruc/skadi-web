import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { NavLink, Outlet } from "react-router";

import { userFingerprint } from "../../crypto/envelope.ts";
import { formatDay, today } from "../../format.ts";
import type { FieldName, Profile } from "../../crypto/vault.ts";
import {
  withContent,
  withPasskey,
  withPassphrase,
  type Consent,
  type OpenVault,
} from "../../vault/content.ts";
import { expiring, FIELDS, filled, problems, tidy } from "../../vault/fields.ts";
import { vaultFile } from "../../vault/file.ts";
import { createPasskey, passkeyOf, passkeysExist } from "../../vault/passkey.ts";
import { useAction } from "../context.tsx";
import { Action, Check, Form, Input, Select, value } from "../parts/Form.tsx";
import { download } from "../parts/download.ts";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { NewPassphrase, readPassphrase, VaultGate } from "./Gate.tsx";
import { Limits } from "./Limits.tsx";
import { useVault } from "./VaultProvider.tsx";

const TABS = [
  ["/cofre", "Dados"],
  ["/cofre/partilhas", "Partilhas"],
  ["/cofre/registo", "Registo de acessos"],
] as const;

/** The frame of the three vault pages. */
export function VaultFrame() {
  const { status, lock, rollback } = useVault();
  return (
    <Page
      title="Cofre"
      intro="Os teus dados pessoais, cifrados."
      actions={status === "open" ? <Action onClick={lock}>Fechar o cofre</Action> : null}
    >
      <nav aria-label="Cofre" className="flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([path, label]) => (
          <NavLink
            key={path}
            to={path}
            end
            className="min-h-11 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent"
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {rollback ? (
        <Message tone="warn">
          O servidor ofereceu uma cópia do cofre mais antiga do que a deste dispositivo. Ficou a
          cópia deste dispositivo. Se não foste tu a repor uma versão antiga, fala com quem gere o
          serviço.
        </Message>
      ) : null}
      <Outlet />
    </Page>
  );
}

/** The data of the vault, and how to keep it. */
export function VaultPage() {
  return (
    <>
      <VaultGate>
        {(open) => (
          <>
            <Completeness profile={open.content.profile} />
            <Data open={open} />
            <ConsentChoice open={open} />
            <Copies open={open} />
            <Keys open={open} />
            <Identity open={open} />
          </>
        )}
      </VaultGate>
      <Limits />
    </>
  );
}

/** The fingerprint of the own key, which another admin compares before giving access. */
function Identity({ open }: { open: OpenVault }) {
  const print = useQuery({
    queryKey: ["own-print", open.document.user_id, open.content.public_key],
    queryFn: () => userFingerprint(open.document.user_id, open.content.public_key),
  });
  return (
    <Section
      title="A tua impressão"
      intro="Se és administrador, outro administrador pede-te este código antes de te dar a chave da equipa. Dita-o ao telefone ou em pessoa."
    >
      <p className="font-mono text-lg font-semibold tracking-wide text-ink">{print.data ?? "…"}</p>
    </Section>
  );
}

function Completeness({ profile }: { profile: Profile }) {
  const done = filled(profile).length;
  const ending = expiring(profile, today());
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="flex justify-between text-sm text-soft">
          <span>Campos preenchidos</span>
          <span className="font-semibold text-ink tabular-nums">
            {done} de {FIELDS.length}
          </span>
        </p>
        <progress
          value={done}
          max={FIELDS.length}
          aria-label="Campos preenchidos"
          className="h-2 w-full appearance-none overflow-hidden rounded-full bg-strong [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-strong [&::-webkit-progress-value]:bg-accent"
        />
      </div>
      {ending.length > 0 ? (
        <Message tone="warn">
          {ending.map((item) => (
            <p key={item.name}>
              {item.label}: {item.expired ? "caducou a" : "termina a"} {formatDay(item.day)}.
            </p>
          ))}
        </Message>
      ) : null}
    </div>
  );
}

function readProfile(form: FormData): Profile {
  return tidy(Object.fromEntries(FIELDS.map(({ name }) => [name, value(form, name)])));
}

function Data({ open }: { open: OpenVault }) {
  const { change } = useVault();
  const [wrong, setWrong] = useState<Partial<Record<FieldName, string>>>({});
  const store = useAction(async (form: FormData) => {
    const profile = readProfile(form);
    const found = problems(profile);
    setWrong(found);
    if (Object.keys(found).length > 0) {
      throw new Error("Há valores por corrigir.");
    }
    await change((now) => withContent(now, { profile }));
  });
  return (
    <Section
      title="Dados de inscrição"
      intro="Preenche só o que quiseres. Sem um campo, a equipa pode ter de to pedir."
    >
      {store.done ? <Message tone="good">Dados guardados.</Message> : null}
      <Form onSubmit={store.act} submit="Guardar" busy={store.busy} error={store.error}>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(({ name, options, ...field }) => {
            const common = {
              name,
              problem: wrong[name],
              defaultValue: open.content.profile[name] ?? "",
              label: field.label,
              help: field.help,
            };
            return options ? (
              <Select key={name} {...common} options={[["", "—"], ...options]} />
            ) : (
              <Input
                key={name}
                {...common}
                type={field.type}
                autoComplete={field.autoComplete ?? "off"}
                maxLength={200}
              />
            );
          })}
        </div>
      </Form>
    </Section>
  );
}

const CHOICES: readonly [Consent, string, string][] = [
  [
    "ask",
    "Perguntar sempre",
    "A equipa pede, tu recebes um aviso e escolhes os campos. A partilha dura no máximo 72 horas.",
  ],
  [
    "signup",
    "Aprovar quando me inscrevo",
    "Partilhas logo que escolhes uma prova, e a equipa inscreve-te mesmo que estejas sem ligação. Dura até 72 horas depois do prazo da equipa, no máximo 30 dias.",
  ],
];

function ConsentChoice({ open }: { open: OpenVault }) {
  const { change } = useVault();
  const choose = useAction((consent: Consent) => change((now) => withContent(now, { consent })));
  return (
    <Section title="Como partilhar">
      <Failure text={choose.error} />
      <fieldset disabled={choose.busy} className="space-y-1">
        <legend className="sr-only">Como partilhar</legend>
        {CHOICES.map(([mode, label, help]) => (
          <label key={mode} className="flex gap-3 rounded-lg p-2 text-sm hover:bg-muted">
            <input
              type="radio"
              name="consent"
              checked={open.content.consent === mode}
              onChange={() => choose.act(mode)}
              className="mt-0.5 size-5 shrink-0 accent-(--accent)"
            />
            <span>
              <span className="font-medium text-ink">{label}</span>
              <span className="block text-soft">{help}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Section>
  );
}

function Copies({ open }: { open: OpenVault }) {
  const { change, stored } = useVault();
  const move = useAction((backup: boolean) => change((now) => withContent(now, {}), backup));
  return (
    <Section
      title="Cópias"
      intro="A cópia é tão segura como a tua frase-passe, porque está cifrada com ela."
    >
      <Failure text={move.error} />
      <Check
        label="Guardar uma cópia cifrada no servidor"
        checked={stored?.backup ?? false}
        disabled={move.busy}
        onChange={(event) => move.act(event.target.checked)}
      />
      <Action onClick={() => download(vaultFile(open.document), "skadi.vault")}>
        Exportar ficheiro .vault
      </Action>
    </Section>
  );
}

function Keys({ open }: { open: OpenVault }) {
  const me = useMe();
  const { change } = useVault();
  const passphrase = useAction(async (form: FormData) => {
    const next = readPassphrase(form);
    await change((now) => withPassphrase(now, next));
  });
  const passkey = useAction(async () => {
    const secret = await createPasskey(me);
    await change((now) => withPasskey(now, secret.credentialId, secret.prf));
  });
  return (
    <Section title="Formas de abrir">
      {passkeysExist() ? (
        <div className="space-y-2">
          <p className="text-sm text-soft">
            {passkeyOf(open.document)
              ? "Este cofre abre com uma chave de acesso e com a frase-passe."
              : "Uma chave de acesso abre o cofre com a impressão digital, o rosto ou o PIN do dispositivo."}
          </p>
          <Failure text={passkey.error} />
          <Action busy={passkey.busy} onClick={() => passkey.act()}>
            {passkeyOf(open.document) ? "Trocar a chave de acesso" : "Criar chave de acesso"}
          </Action>
        </div>
      ) : null}
      <details className="rounded-lg border border-line p-3">
        <summary className="text-sm font-medium text-ink">Mudar a frase-passe</summary>
        <div className="space-y-4 pt-4">
          {passphrase.done ? <Message tone="good">A frase-passe mudou.</Message> : null}
          <Form
            onSubmit={passphrase.act}
            submit="Mudar frase-passe"
            busy={passphrase.busy}
            error={passphrase.error}
            look="quiet"
          >
            <NewPassphrase />
          </Form>
        </div>
      </details>
    </Section>
  );
}
