/** What starts the app: the page is drawn, and the worker that keeps the shell is registered. */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { createApi } from "./api/client.ts";
import { App } from "./ui/App.tsx";
import { newClient } from "./ui/context.tsx";

/** Draw the app in `root`. A page without the element draws nothing. */
export function mount(root: HTMLElement | null, origin: string): void {
  if (!root) {
    return;
  }
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter>
        <App api={createApi(origin)} client={newClient()} />
      </BrowserRouter>
    </StrictMode>,
  );
}

interface Workers {
  serviceWorker?: { register: (url: string) => Promise<unknown> };
}

/** Register the worker of the shell. Only the built app has one. */
export function registerWorker(production: boolean, from: Workers): void {
  if (production && from.serviceWorker) {
    void from.serviceWorker.register("/sw.js");
  }
}
