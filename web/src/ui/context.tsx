/** The client for every page, and the two ways pages use it: read and act. */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { Api } from "../api/client.ts";
import { reads } from "../api/queries.ts";

type Services = { api: Api; read: ReturnType<typeof reads> };

const ServicesContext = createContext<Services | null>(null);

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

/** Run a change, then read again what is on screen. */
export function useAction<Input = void, Output = unknown>(
  run: (input: Input) => Promise<Output>,
  done?: (output: Output, input: Input) => void,
) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: run,
    onSuccess: async (output, input) => {
      await client.invalidateQueries();
      done?.(output, input);
    },
  });
  return {
    act: mutation.mutate,
    busy: mutation.isPending,
    done: mutation.isSuccess,
    error: mutation.error ? mutation.error.message : "",
  };
}
