/** What comes before an open vault: create it, bring it to this device, or unlock it. */

import { Fingerprint } from "lucide-react";
import { useState, type ReactNode } from "react";

import { MIN_PASSPHRASE } from "../../crypto/vault.ts";
import { after, createVault, openWithPassphrase, type OpenVault } from "../../vault/content.ts";
import { readVaultFile } from "../../vault/file.ts";
import { passkeyOf, passkeysExist } from "../../vault/passkey.ts";
import { useAction } from "../context.tsx";
import { Action, Check, Form, Input } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loading, Message } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { useVault } from "./VaultProvider.tsx";

/** Show the content only with an open vault. */
export function VaultGate({ children }: { children: (open: OpenVault) => ReactNode }) {
  const vault = useVault();
  if (vault.open) {
    return <>{children(vault.open)}</>;
  }
  if (vault.status === "loading") {
    return <Loading />;
  }
  if (vault.status === "locked") {
    return <Unlock />;
  }
  return (
    <>
      {vault.status === "elsewhere" ? (
        <Message tone="warn">
          <p className="font-semibold">O teu cofre está noutro dispositivo.</p>
          <p>
            Não guardaste uma cópia no servidor. Traz o ficheiro .vault desse dispositivo, ou cria
            um cofre novo e volta a preencher os dados.
          </p>
        </Message>
      ) : null}
      <Create />
      <Import />
    </>
  );
}

function Unlock() {
  const vault = useVault();
  const unlock = useAction((form: FormData) => vault.unlock(String(form.get("passphrase"))));
  const passkey = useAction(() => vault.unlockWithPasskey());
  const canUsePasskey =
    Boolean(vault.stored && passkeyOf(vault.stored.document)) && passkeysExist();
  return (
    <Section
      title="Abrir o cofre"
      intro="Os dados estão cifrados neste dispositivo. O servidor não os consegue ler."
    >
      {vault.behind ? (
        <Message tone="warn">
          O cofre mudou noutro dispositivo, e não há cópia no servidor. Se guardares aqui, fica a
          versão deste dispositivo.
        </Message>
      ) : null}
      <Failure text={passkey.error} />
      {canUsePasskey ? (
        <Action look="main" busy={passkey.busy} onClick={() => passkey.act()}>
          <Fingerprint aria-hidden="true" className="size-4" />
          Abrir com chave de acesso
        </Action>
      ) : null}
      <Form
        onSubmit={unlock.act}
        submit={unlock.busy ? "A abrir…" : "Abrir"}
        busy={unlock.busy}
        error={unlock.error}
        look={canUsePasskey ? "quiet" : "main"}
      >
        <Input
          label="Frase-passe do cofre"
          name="passphrase"
          type="password"
          autoComplete="off"
          required
        />
      </Form>
    </Section>
  );
}

/** Two equal fields for a new passphrase. */
export function NewPassphrase() {
  return (
    <>
      <Input
        label="Frase-passe nova"
        name="passphrase"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSPHRASE}
        required
        help="Pelo menos 12 caracteres, e diferente da palavra-passe da conta."
      />
      <Input
        label="Repete a frase-passe"
        name="repeated"
        type="password"
        autoComplete="new-password"
        required
      />
    </>
  );
}

/** Read a new passphrase, and refuse a typing mistake. */
export function readPassphrase(form: FormData): string {
  const passphrase = String(form.get("passphrase"));
  if (passphrase.normalize("NFKC").length < MIN_PASSPHRASE) {
    throw new Error("A frase-passe precisa de pelo menos 12 caracteres.");
  }
  if (passphrase !== form.get("repeated")) {
    throw new Error("As duas frases-passe são diferentes.");
  }
  return passphrase;
}

function Create() {
  const { id } = useMe();
  const { save } = useVault();
  const create = useAction(async (form: FormData) =>
    save(await createVault(id, readPassphrase(form)), form.has("backup")),
  );
  return (
    <Section
      title="Criar o cofre"
      intro="O cofre guarda os dados que as inscrições pedem. Só tu o abres. Quando partilhas, a equipa recebe só os campos que escolhes, para uma prova e durante pouco tempo."
    >
      <Form
        onSubmit={create.act}
        submit={create.busy ? "A criar…" : "Criar cofre"}
        busy={create.busy}
        error={create.error}
      >
        <NewPassphrase />
        <Check
          name="backup"
          defaultChecked
          label="Guardar uma cópia cifrada no servidor"
          help="Serve para abrires o cofre noutro dispositivo, ou se o navegador apagar os dados."
        />
        <Check
          name="understood"
          required
          label="Percebo que ninguém consegue recuperar a frase-passe"
          help="Se a esqueceres, tens de criar um cofre novo."
        />
      </Form>
    </Section>
  );
}

function Import() {
  const { id } = useMe();
  const { save, server } = useVault();
  const [file, setFile] = useState<File | null>(null);
  const load = useAction(async (form: FormData) => {
    const document = await readVaultFile(file ?? new Blob(), id);
    const open = await openWithPassphrase(document, String(form.get("passphrase"))).catch(() => {
      throw new Error("A frase-passe não abre este ficheiro.");
    });
    await save(await after(open, server?.revision ?? 0), form.has("backup"));
  });
  return (
    <Section
      title="Trazer um cofre"
      intro="Usa o ficheiro .vault que exportaste noutro dispositivo."
    >
      <Form onSubmit={load.act} submit="Importar" busy={load.busy} error={load.error} look="quiet">
        <Input
          label="Ficheiro .vault"
          name="file"
          type="file"
          accept=".vault,application/json"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <Input
          label="Frase-passe do ficheiro"
          name="passphrase"
          type="password"
          autoComplete="off"
          required
        />
        <Check name="backup" defaultChecked label="Guardar uma cópia cifrada no servidor" />
      </Form>
    </Section>
  );
}
