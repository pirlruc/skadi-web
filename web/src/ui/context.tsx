/** The client for every page, and the two ways pages use it: read and act. */

import {
  MutationCache,
  QueryCache,
  QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";

import { Problem, type Api } from "../api/client.ts";
import { reads } from "../api/queries.ts";

type Services = { api: Api; read: ReturnType<typeof reads> };

const ServicesContext = createContext<Services | null>(null);

/**
 * Make the store of answers. It lives as long as the page. An answer 401 to anything but the question
 * of who is signed in ends the session here, so every page leaves for the sign-in the same way.
 */
export function newClient(): QueryClient {
  const expired = (error: Error) => {
    if (error instanceof Problem && error.status === 401 && client.getQueryData(["me"])) {
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      client.setQueryData(["me"], null);
    }
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: expired }),
    mutationCache: new MutationCache({ onError: expired }),
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  return client;
}

/** Give the client to the pages below. */
export function ServicesProvider({ api, children }: { api: Api; children: ReactNode }) {
  const services = useMemo(() => ({ api, read: reads(api) }), [api]);
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

/** Return the client and its reads. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error("no services");
  }
  return services;
}

/**
 * Run a change, then read again what is on screen. The answer goes to `done` and nowhere else, so
 * the cache of mutations never holds what an action returned. It drops the rest when nothing watches it.
 */
export function useAction<Input = void, Output = unknown>(
  run: (input: Input) => Promise<Output>,
  done?: (output: Output, input: Input) => void,
) {
  const client = useQueryClient();
  const answer = useRef<{ output: Output } | null>(null);
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: async (input: Input): Promise<void> => {
      answer.current = { output: await run(input) };
    },
    onSuccess: async (_, input) => {
      await client.invalidateQueries();
      const kept = answer.current;
      answer.current = null;
      if (kept) {
        done?.(kept.output, input);
      }
    },
  });
  return {
    act: mutation.mutate,
    busy: mutation.isPending,
    done: mutation.isSuccess,
    error: mutation.error ? mutation.error.message : "",
  };
}
