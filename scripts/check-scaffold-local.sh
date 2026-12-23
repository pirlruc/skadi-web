#!/bin/sh
# GS-LOCAL-001: scaffold checks from the commondevops pin, not a second copy.
set -eu

ROOT="$(git rev-parse --show-toplevel)"
cd "${ROOT}"
dest="$(sh scripts/commondevops-pin.sh)"

held="${ROOT}/.cache"
stage="$(mktemp -d)"
mv "${held}" "${stage}/cache"
python3 "${stage}/cache/commondevops/scripts/check-guardrails-packs.py" --root "${ROOT}"
mv "${stage}/cache" "${held}"
rmdir "${stage}"

venv="${ROOT}/.cache/scaffold-venv"
if [ ! -x "${venv}/bin/python" ]; then
	py=python3
	if command -v python3.13 >/dev/null 2>&1; then
		py=python3.13
	fi
	"${py}" -m venv "${venv}"
	"${venv}/bin/pip" install -q --require-hashes -r "${dest}/scripts/scaffold-requirements.txt"
fi
"${venv}/bin/python" "${dest}/scripts/issues-sync.py" --yaml docs/issues.yml --validate-only
