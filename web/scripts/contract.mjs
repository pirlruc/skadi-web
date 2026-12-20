/** Compare the files of the API contract with the release that `api.lock` names. `--update TAG` changes the release. */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const LOCK = "api.lock";
const lock = JSON.parse(readFileSync(LOCK, "utf8"));
const [flag, tag] = process.argv.slice(2);
const update = flag === "--update";
if (flag && !(update && /^v\d+\.\d+\.\d+$/.test(tag ?? ""))) {
  throw new Error("usage: contract.mjs [--update vX.Y.Z]");
}
const release = update ? tag : lock.tag;

async function read(path) {
  const reply = await fetch(`https://raw.githubusercontent.com/${lock.repo}/${release}/${path}`);
  if (!reply.ok) {
    throw new Error(`${path} at ${release}: HTTP ${reply.status}`);
  }
  return Buffer.from(await reply.arrayBuffer());
}

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

for (const file of lock.files) {
  const bytes = await read(file.source);
  if (update) {
    writeFileSync(file.path, bytes);
    file.sha256 = digest(bytes);
  }
  const same = digest(bytes) === file.sha256 && digest(readFileSync(file.path)) === file.sha256;
  if (!same) {
    throw new Error(`${file.path} is not ${file.source} of ${lock.repo} ${release}`);
  }
  console.log(`${file.path}: ${release}`);
}
if (update) {
  writeFileSync(LOCK, `${JSON.stringify({ ...lock, tag: release }, null, 2)}\n`);
}
