#!/usr/bin/env python3
"""Fail when a marked value of the browser tests is in something that the server keeps.

Read the marked values from web/e2e/people.ts, and the text to search from standard input.
"""

import base64
import re
import sys
from pathlib import Path

CONTROL = "admin-desktop-"


def marked() -> list[str]:
    """Return the values that only the devices may know."""
    source = Path("web/e2e/people.ts").read_text(encoding="utf-8")
    block = source.split("export const MARKED = {", 1)[1].split("}", 1)[0]
    return re.findall(r': "([^"]+)"', block)


def spellings(value: str) -> set[bytes]:
    """Return the value as text, as hex, and as base64 at every offset."""
    raw = value.encode()
    found = {raw.lower(), raw.hex().encode()}
    for shift in range(3):
        whole = base64.b64encode(b"\0" * shift + raw)
        # The first and last characters depend on the bytes around the value.
        found.add(whole[4 if shift else 0 : len(whole) // 4 * 4 - 4].lower())
    return found


def main() -> int:
    """Search, and check first that the search sees the data at all."""
    values = marked()
    text = sys.stdin.buffer.read().lower()
    if len(values) < 8 or CONTROL.encode() not in text:
        print("leak check: the input is not the data of the browser tests", file=sys.stderr)
        return 1
    leaked = [value for value in values if any(form in text for form in spellings(value))]
    for value in leaked:
        print(f"leak check: the server knows {value!r}", file=sys.stderr)
    if not leaked:
        print(f"leak check: none of {len(values)} marked values in {len(text)} bytes")
    return 1 if leaked else 0


if __name__ == "__main__":
    sys.exit(main())
