#!/bin/sh
# The API image of the browser tests is the release of web/api.lock, pinned by digest (CI-018).
set -eu

cd "$(git rev-parse --show-toplevel)"
python3 - <<'PY'
import json
import re
import sys
from pathlib import Path

tag = json.loads(Path("web/api.lock").read_text(encoding="utf-8"))["tag"].removeprefix("v")
compose = Path("docker-compose.e2e.yml").read_text(encoding="utf-8")
found = re.search(r"SKADI_API_IMAGE:-ghcr\.io/pirlruc/skadi-api:([^@}\s]+)@sha256:[0-9a-f]{64}\}", compose)
if not found:
    sys.exit("docker-compose.e2e.yml: the default skadi-api image needs a tag and a digest")
if found.group(1) != tag:
    sys.exit(f"docker-compose.e2e.yml has skadi-api {found.group(1)}, and web/api.lock has {tag}")
print(f"skadi-api {tag} is the image of the browser tests")
PY
