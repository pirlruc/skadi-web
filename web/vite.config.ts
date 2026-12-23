import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const PUBLIC = ["/", "/theme.js", "/icon.svg", "/icon-192.png", "/manifest.webmanifest"];

/** Write the service worker with the files that the first page needs. The other parts are cached when used. */
function serviceWorker(): Plugin {
  return {
    name: "service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const items = Object.values(bundle);
      const needed = items.filter((item) =>
        item.type === "chunk" ? item.isEntry : item.fileName.endsWith(".css"),
      );
      const files = [...PUBLIC, ...needed.map((item) => `/${item.fileName}`)];
      const source = readFileSync("pwa/sw.js", "utf8");
      const version = createHash("sha256")
        .update(source)
        .update(Object.keys(bundle).sort().join())
        .digest("hex")
        .slice(0, 12);
      const head = `const VERSION = ${JSON.stringify(version)};\nconst FILES = ${JSON.stringify(files)};\n`;
      this.emitFile({ type: "asset", fileName: "sw.js", source: head + source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss(), serviceWorker()],
    server: {
      host: "127.0.0.1",
      port: 5183,
      proxy: { "/api": env.API_PROXY_TARGET || "http://127.0.0.1:8010" },
    },
  };
});
