#!/bin/sh
# Run the browser tests against the real API, then search what the server kept for personal data.
# SKADI_API_IMAGE chooses the API. The default is the release in web/api.lock.
# SHOTS=1 also writes a picture of every page to web/test-results/shots.
set -eu

cd "$(git rev-parse --show-toplevel)"
PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble
if [ -z "${SKADI_API_IMAGE:-}" ]; then
	SKADI_API_IMAGE="ghcr.io/pirlruc/skadi-api:$(python3 -c 'import json; print(json.load(open("web/api.lock"))["tag"].removeprefix("v"))')"
fi
export SKADI_API_IMAGE WEB_PORT=15183 MAILPIT_PORT=18025
COMPOSE="docker compose -p skadi-web-e2e -f docker-compose.yml -f docker-compose.e2e.yml"

cleanup() {
	$COMPOSE down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup
$COMPOSE up --wait --build --quiet-pull

docker run --rm --network host --ipc host -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/web:/src" -w /src \
	-e CI=1 -e WEB_URL="http://127.0.0.1:$WEB_PORT" -e MAIL_URL="http://127.0.0.1:$MAILPIT_PORT" \
	-e SHOTS="${SHOTS:+test-results/shots}" "$PLAYWRIGHT_IMAGE" npx playwright test "$@"

echo "==> personal data on the server"
{
	$COMPOSE exec -T postgres pg_dump -U skadi -d skadi
	$COMPOSE logs --no-color
	ids="$(curl -fsS "http://127.0.0.1:$MAILPIT_PORT/api/v1/messages?limit=500" | python3 -c 'import json, sys; print(*(m["ID"] for m in json.load(sys.stdin)["messages"]))')"
	for id in $ids; do
		curl -fsS "http://127.0.0.1:$MAILPIT_PORT/api/v1/message/$id/raw"
	done
} | python3 scripts/check-leaks.py
echo "==> e2e passed"
