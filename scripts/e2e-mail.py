#!/usr/bin/env python3
"""Write every mail that Mailpit kept to one file, so a search can read it.

Usage: e2e-mail.py PORT OUTPUT_FILE
"""

import http.client
import json
import sys
from pathlib import Path

LIMIT = 500


def fetch(port: int, path: str) -> bytes:
    """Return the body of an answer of the Mailpit of the local stack."""
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    try:
        connection.request("GET", path)
        answer = connection.getresponse()
        body = answer.read()
        if answer.status != 200:
            raise RuntimeError(f"{path}: HTTP {answer.status}")
        return body
    finally:
        connection.close()


def main(argv: list[str]) -> int:
    """Fetch the raw text of each mail, and fail when there is none."""
    if len(argv) != 3 or not argv[1].isdigit():
        print("usage: e2e-mail.py PORT OUTPUT_FILE", file=sys.stderr)
        return 2
    port = int(argv[1])
    ids = [message["ID"] for message in json.loads(fetch(port, f"/api/v1/messages?limit={LIMIT}"))["messages"]]
    if not ids:
        print("e2e-mail: Mailpit has no mail, so the search would read nothing", file=sys.stderr)
        return 1
    Path(argv[2]).write_bytes(b"\n".join(fetch(port, f"/api/v1/message/{one}/raw") for one in ids))
    print(f"e2e-mail: {len(ids)} mails")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
