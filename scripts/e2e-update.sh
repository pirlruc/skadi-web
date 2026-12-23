#!/bin/sh
# Deploy a changed build to the running stack, for the update check of node-e2e (WEB-PWA-001).
# Run it in web/. It changes the copy of the repository on the runner, and nothing else.
set -eu

printf '\nconsole.debug("e2e update %s");\n' "$(date +%s)" >>src/main.tsx
docker compose up --detach --build --wait web
