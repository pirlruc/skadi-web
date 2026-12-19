import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { createApi } from "./api/client.ts";
import { App } from "./ui/App.tsx";
import { newClient } from "./ui/context.tsx";
import "./index.css";

const root = document.getElementById("root");
if (root) {
  const client = newClient();
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter>
        <App api={createApi(window.location.origin)} client={client} />
      </BrowserRouter>
    </StrictMode>,
  );
}
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js");
}
