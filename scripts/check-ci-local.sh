#!/bin/sh
# Local parity for the web app, its image, and the browser tests (CI-008).
# Same paths, excludes, and tool versions as the hosted jobs. A job that cannot run here prints "skipped:".
# ci-jobs: node-quality client-contract browser secret-leak required
set -eu

ROOT="$(CDPATH='' cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

IMAGE=skadi-web:local
IMAGE_MB="$(python3 scripts/read-threshold.py docs/guardrails/docker/profile.thresholds.yml image_max_size_mb)"
MAX_BYTES=$((IMAGE_MB * 1024 * 1024))
NODE_IMAGE=node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# The comparisons with the base branch need the current one.
git fetch --quiet origin main

echo "==> pins, thresholds, docs, callers"
sh scripts/check-pins.sh
sh scripts/check-threshold-drift.sh
sh scripts/check-workflow-callers.sh
PATH="$ROOT/.cache/scaffold-venv/bin:$PATH" sh .github/scaffold/scripts/check-ci-jobs.sh . || {
	echo "ci-jobs check needs .cache/scaffold-venv, which the scaffold step below creates. Run the gate again." >&2
}
for file in README.md CHANGELOG.md docs/ai-agent-handoff.md docs/issues.yml; do
	test -s "$file"
done
python3 scripts/lint-doc-links.py

echo "==> secrets"
# From the root, over the history of every branch. No hosted job runs Gitleaks, so this is stricter than CI.
GIT_COMMON="$(git rev-parse --path-format=absolute --git-common-dir)"
docker run --rm -u "$(id -u):$(id -g)" -v "$ROOT:$ROOT:ro" -v "$GIT_COMMON:$GIT_COMMON:ro" -w "$ROOT" \
	ghcr.io/gitleaks/gitleaks@sha256:b109bc5f8f76a38196a3e413704fc5b9e3c32360bce4e4b603bd6f45b3721dbb \
	detect --source . --no-banner --redact

echo "==> scaffold"
sh scripts/check-scaffold-local.sh

echo "==> ops.yml: docs, policy, pins, scaffold, threshold drift, suppressions"
# The jobs of the hosted workflow, from the pinned commondevops. The guardrails token is not needed here.
sh scripts/run-ops-local.sh .github/workflows/ops.yml

echo "==> contract (client-contract: lock and release)"
python3 .github/scaffold/scripts/contract_lock.py --root . --lock web/api.lock check --release

echo "==> web gates (node-quality)"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT/web:/src" -w /src "$NODE_IMAGE" sh -ec '
	npm ci --no-audit --no-fund
	npm audit --audit-level=high
	npm run generate:api
	npm run format:check
	npm run typecheck
	npm run lint
	npm run test:coverage'
# client-contract: the committed client is the generated one.
git diff --exit-code -- web/src/api
echo "skipped: node-quality coverage floors from the pinned profile (the test command enforces 95 itself, and check-threshold-drift compares it), strict_tsconfigs (tsc runs with strict)"

echo "==> image (web-build, web-scan)"
docker build -q -t "$IMAGE" web
size="$(docker image inspect "$IMAGE" --format '{{.Size}}')"
echo "$IMAGE $size bytes (limit $MAX_BYTES)"
test "$size" -le "$MAX_BYTES"
echo "skipped: web-lint, web-scan, compose-smoke headers (the hosted containerdevops jobs have no local runner)"

echo "==> browser tests (browser, secret-leak)"
sh scripts/e2e.sh
echo "skipped: browser axe and installable-app checks, image-guard (Dependabot only), web-publish, release (tag push), mutation-node (schedule; npm run mutation:<group> runs one group of it here)"

echo "==> check-ci-local passed"
