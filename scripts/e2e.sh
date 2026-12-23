#!/bin/sh
# Run the browser tests against the real API, then search what the server kept for personal data.
# Arguments go to `playwright test`, for example `--project=desktop race-day`.
# SKADI_API_IMAGE chooses another API. The default is the release in web/api.lock, pinned by digest.
# SHOTS=1 also writes a picture of every page to web/test-results/shots.
# KEEP_STACK=1 leaves the stack running and does not search: the hosted secret-leak job does both.
# The data that the search reads is in leak-data/. A fresh checkout gets web/node_modules from the lockfile.
set -eu

cd "$(git rev-parse --show-toplevel)"
ROOT="$PWD"
PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
sh scripts/check-api-image.sh
export WEB_PORT="${WEB_PORT:-15183}" MAILPIT_PORT="${MAILPIT_PORT:-18025}"
COMPOSE="docker compose -p skadi-web-e2e -f docker-compose.yml -f docker-compose.e2e.yml"
LEAK="$ROOT/leak-data"

cleanup() {
	if [ -z "${KEEP_STACK:-}" ]; then
		$COMPOSE down -v --remove-orphans >/dev/null 2>&1 || true
	fi
}
trap cleanup EXIT
$COMPOSE down -v --remove-orphans >/dev/null 2>&1 || true
$COMPOSE up --wait --build --quiet-pull

docker run --rm --network host --ipc host -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT/web:/src" -w /src \
	-e CI=1 -e WEB_URL="http://127.0.0.1:$WEB_PORT" -e MAIL_URL="http://127.0.0.1:$MAILPIT_PORT" \
	-e SHOTS="${SHOTS:+test-results/shots}" "$PLAYWRIGHT_IMAGE" \
	sh -c 'if [ ! -d node_modules ]; then npm ci --no-audit --no-fund; fi; exec npx --no-install playwright test "$@"' playwright "$@"

echo "==> what the server kept"
rm -rf "$LEAK"
mkdir -p "$LEAK/sources"
# One name=value line for each marked value of the tests.
sed -n '/^export const MARKED = {/,/^} as const;/p' web/e2e/people.ts | sed -n 's/^ *\([a-z]*\): "\(.*\)",$/\1=\2/p' >"$LEAK/markers.env"
$COMPOSE exec -T postgres pg_dump -U skadi -d skadi >"$LEAK/sources/database.sql"
$COMPOSE logs --no-color >"$LEAK/sources/logs.txt"
python3 scripts/e2e-mail.py "$MAILPIT_PORT" "$LEAK/sources/mail.txt"
if [ -z "${KEEP_STACK:-}" ]; then
	echo "==> personal data on the server"
	python3 "$(sh scripts/commondevops-pin.sh)/scripts/check_secret_leak.py" --markers "$LEAK/markers.env" --sources "$LEAK/sources"
fi
echo "==> e2e passed"
