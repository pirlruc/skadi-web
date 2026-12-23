/** The vault of the signed-in account. Its content lives in memory, and locks after a while. */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ask, Problem, type Api, type Schemas } from "../../api/client.ts";
import {
  after,
  checksum,
  openWithPasskey,
  openWithPassphrase,
  type OpenVault,
} from "../../vault/content.ts";
import { filled, remindFrom } from "../../vault/fields.ts";
import { askPasskey, passkeyOf } from "../../vault/passkey.ts";
import { isBehind, newest, type Copies } from "../../vault/state.ts";
import { readVault, writeVault, type StoredVault } from "../../vault/store.ts";
import { useServices } from "../context.tsx";
import { useMe } from "../session.tsx";

const IDLE_MS = 15 * 60_000;

interface VaultState {
  /** `elsewhere` means that the account has a vault, but this device has no copy. */
  status: "loading" | "none" | "elsewhere" | "locked" | "open";
  stored: StoredVault | null;
  server: Schemas["VaultView"] | null;
  behind: boolean;
  open: OpenVault | null;
  unlock: (passphrase: string) => Promise<void>;
  unlockWithPasskey: () => Promise<void>;
  lock: () => void;
  /** Store a new vault here and on the server. */
  save: (next: OpenVault, backup?: boolean) => Promise<void>;
  /** Change the newest version of the open vault. Changes wait for each other, so none is lost. */
  change: (edit: (open: OpenVault) => Promise<OpenVault>, backup?: boolean) => Promise<void>;
}

const VaultContext = createContext<VaultState | null>(null);

async function readCopies(api: Api, userId: string): Promise<Copies> {
  const stored = await readVault(userId);
  try {
    return { stored, server: await ask(api.GET("/api/v1/me/vault")) };
  } catch (error) {
    // Without a connection, the copy on this device still opens.
    if (error instanceof Problem && error.code === "offline" && stored) {
      return { stored, server: null };
    }
    throw error;
  }
}

function statusOf(copies: Copies | undefined, open: OpenVault | null): VaultState["status"] {
  if (open) {
    return "open";
  }
  if (!copies) {
    return "loading";
  }
  if (newest(copies)) {
    return "locked";
  }
  return copies.server ? "elsewhere" : "none";
}

async function store(
  api: Api,
  next: OpenVault,
  known: number,
  backup: boolean,
): Promise<OpenVault> {
  const numbered = next.document.revision > known ? next : await after(next, known);
  const body = {
    based_on: known,
    revision: numbered.document.revision,
    public_key: numbered.content.public_key,
    checksum: await checksum(numbered),
    filled_fields: filled(numbered.content.profile),
    backup: backup ? numbered.document : null,
  };
  await ask(api.PUT("/api/v1/me/vault", { body }));
  const { revision } = numbered.document;
  await writeVault({
    document: numbered.document,
    synced: revision,
    backup,
    remindFrom: remindFrom(numbered.content.profile),
  });
  return numbered;
}

function knownRevision(copies: Copies | undefined, stored: StoredVault | null): number {
  return Math.max(copies?.server?.revision ?? 0, stored?.synced ?? 0);
}

function useLockWhenIdle(open: boolean, lock: () => void): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    let timer = window.setTimeout(lock, IDLE_MS);
    const restart = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(lock, IDLE_MS);
    };
    const signs = ["pointerdown", "keydown"] as const;
    signs.forEach((sign) => window.addEventListener(sign, restart));
    return () => {
      window.clearTimeout(timer);
      signs.forEach((sign) => window.removeEventListener(sign, restart));
    };
  }, [open, lock]);
}

async function tryOpen(attempt: Promise<OpenVault>): Promise<OpenVault> {
  return attempt.catch(() => {
    throw new Error("A frase-passe não abre este cofre.");
  });
}

/** Run tasks one after the other. A task that fails does not stop the next one. */
function useQueue() {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  return useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = last.current.then(task);
    // The caller gets the error. The queue only waits for the end.
    last.current = run.then(
      () => null,
      () => null,
    );
    return run;
  }, []);
}

/** Give the vault to the pages below. */
export function VaultProvider({ children }: { children: ReactNode }) {
  const { api } = useServices();
  const me = useMe();
  const [open, setOpen] = useState<OpenVault | null>(null);
  // The newest version, which changes build on. It goes only after the changes before the lock.
  const held = useRef<OpenVault | null>(null);
  const shown = useRef(false);
  const show = useCallback((next: OpenVault) => {
    held.current = next;
    shown.current = true;
    setOpen(next);
  }, []);
  const inTurn = useQueue();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["vault", me.id], queryFn: () => readCopies(api, me.id) });
  const lock = useCallback(() => {
    shown.current = false;
    setOpen(null);
    void inTurn(async () => {
      if (!shown.current) {
        held.current = null;
      }
    });
  }, [inTurn]);
  useLockWhenIdle(open !== null, lock);
  const copies = query.data;
  const refetch = query.refetch;

  const state = useMemo<VaultState>(() => {
    const stored = copies ? newest(copies) : null;
    const document = () => {
      if (!stored) {
        throw new Error("Ainda não há um cofre neste dispositivo.");
      }
      return stored.document;
    };
    const keep = async (next: OpenVault, backup?: boolean) => {
      // An earlier change may be newer than what this page shows.
      const now = client.getQueryData<Copies>(["vault", me.id]);
      const before = now ? newest(now) : null;
      const saved = await store(
        api,
        next,
        knownRevision(now, before),
        backup ?? before?.backup ?? true,
      );
      await refetch();
      return saved;
    };
    return {
      status: statusOf(copies, open),
      stored,
      server: copies?.server ?? null,
      behind: copies ? isBehind(copies) : false,
      open,
      lock,
      unlock: async (passphrase) => show(await tryOpen(openWithPassphrase(document(), passphrase))),
      unlockWithPasskey: async () => {
        const secret = await askPasskey(passkeyOf(document()) ?? "");
        show(await openWithPasskey(document(), secret.prf));
      },
      save: (next, backup) => inTurn(async () => show(await keep(next, backup))),
      change: (edit, backup) =>
        inTurn(async () => {
          if (!held.current) {
            throw new Error("O cofre fechou-se. Abre-o e tenta outra vez.");
          }
          held.current = await keep(await edit(held.current), backup);
          // A vault that was closed meanwhile stays closed.
          if (shown.current) {
            setOpen(held.current);
          }
        }),
    };
  }, [api, client, copies, inTurn, lock, me.id, open, refetch, show]);

  return <VaultContext value={state}>{children}</VaultContext>;
}

/** Return the vault. Only for pages below `VaultProvider`. */
export function useVault(): VaultState {
  const state = useContext(VaultContext);
  if (!state) {
    throw new Error("no vault");
  }
  return state;
}
