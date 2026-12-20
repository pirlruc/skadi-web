#!/bin/sh
# Local parity for the web app, its image, and the browser tests (CI-008).
# ci-jobs: node-quality contract web-lint web-build web-scan web-publish compose-smoke docs ignore-horizon workflow-policy pins scaffold-verify threshold-drift suppressions dependency-review codeql scorecard release required
set -eu

ROOT="$(CDPATH='' cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

IMAGE=skadi-web:local
IMAGE_MB="$(python3 scripts/read-threshold.py docs/guardrails/docker/profile.thresholds.yml image_max_size_mb)"
MAX_BYTES=$((IMAGE_MB * 1024 * 1024))
NODE_IMAGE=node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

echo "==> pins, thresholds, docs, callers"
sh scripts/check-pins.sh
sh scripts/check-threshold-drift.sh
sh scripts/check-workflow-callers.sh
for file in README.md CHANGELOG.md docs/ai-agent-handoff.md docs/issues.yml; do
	test -s "$file"
done
python3 scripts/lint-doc-links.py

echo "==> suppressions"
python3 scripts/check_suppressions.py --base origin/main

echo "==> secrets"
# The same version, folder, and range as in CI: from web/, over the history of every branch.
GIT_COMMON="$(git rev-parse --path-format=absolute --git-common-dir)"
docker run --rm -u "$(id -u):$(id -g)" -v "$ROOT:$ROOT:ro" -v "$GIT_COMMON:$GIT_COMMON:ro" -w "$ROOT/web" \
	ghcr.io/gitleaks/gitleaks@sha256:b109bc5f8f76a38196a3e413704fc5b9e3c32360bce4e4b603bd6f45b3721dbb \
	detect --source . --no-banner --redact

echo "==> scaffold"
sh scripts/check-scaffold-local.sh

echo "==> ignore horizon and workflow policy"
# The scaffold step cloned the pinned commondevops. Its scripts are the ones CI runs.
TOOL="$ROOT/.cache/commondevops/scripts"
# CI does not have the cache in the repository, and commondevops has ignore files of its own.
stage="$(mktemp -d)"
mv .cache "$stage/cache"
horizon=0
python3 "$stage/cache/commondevops/scripts/check_ignore_horizon.py" "$ROOT" || horizon=$?
mv "$stage/cache" .cache
rmdir "$stage"
test "$horizon" -eq 0
python3 "$TOOL/check_concurrency_groups.py" .github/workflows
.cache/scaffold-venv/bin/python "$TOOL/check_workflow_permissions.py" .github/workflows

echo "==> web gates"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT/web:/src" -w /src "$NODE_IMAGE" sh -ec '
	npm ci --no-audit --no-fund
	npm audit --audit-level=high
	npm run contract
	npm run generate:api
	npm run typecheck
	npm run lint
	npm run test:coverage'
git diff --exit-code -- web/src/api/schema.d.ts

echo "==> image"
docker build -q -t "$IMAGE" web
size="$(docker image inspect "$IMAGE" --format '{{.Size}}')"
echo "$IMAGE $size bytes (limit $MAX_BYTES)"
test "$size" -le "$MAX_BYTES"

echo "==> browser tests"
sh scripts/e2e.sh

echo "==> check-ci-local passed"
