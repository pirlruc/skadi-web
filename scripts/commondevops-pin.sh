#!/bin/sh
# Print the folder of the commondevops checkout at the pinned commit, and clone it first when it is missing.
# GS-LOCAL-001: scaffold checks and the leak search run the scripts of the pin, not a second copy.
# The commit is the one of the commondevops v6.32.0 workflows in .github/workflows (CI-034).
set -eu

ROOT="$(git rev-parse --show-toplevel)"
PIN=d234216b59db46b921ff431439f2693beb42cb78
dest="${ROOT}/.cache/commondevops"

if ! git -C "${dest}" rev-parse --verify HEAD >/dev/null 2>&1 || [ "$(git -C "${dest}" rev-parse HEAD)" != "${PIN}" ]; then
	rm -rf "${dest}"
	mkdir -p "${ROOT}/.cache"
	git clone --quiet --filter=blob:none --no-checkout https://github.com/pirlruc/commondevops.git "${dest}" >&2
	git -C "${dest}" fetch --quiet --depth 1 origin "${PIN}" >&2
	git -C "${dest}" checkout --quiet --detach FETCH_HEAD >&2
fi
echo "${dest}"
