#!/bin/sh
# Fail when the project gates are below the pinned guardrails profile.
set -eu

cd "$(git rev-parse --show-toplevel)"
PROFILE=docs/guardrails/node/profile.thresholds.yml

expect() {
	if ! grep -F -q -- "$2" "$1"; then
		echo "pinned gates drifted: $1 lacks $2" >&2
		exit 1
	fi
}

lines="$(python3 scripts/read-threshold.py "$PROFILE" statement_coverage)"
branches="$(python3 scripts/read-threshold.py "$PROFILE" branch_coverage)"
mutation="$(python3 scripts/read-threshold.py "$PROFILE" mutation_score_min)"
expect web/package.json "--test-coverage-lines=$lines"
expect web/package.json "--test-coverage-branches=$branches"
expect .github/workflows/ci.yml "statement_coverage: $lines"
expect .github/workflows/ci.yml "branch_coverage: $branches"
expect web/stryker.config.json "\"break\": $mutation"
echo "coverage $lines/$branches, mutation score $mutation"
