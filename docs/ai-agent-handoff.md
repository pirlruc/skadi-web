# AI Agent Handoff

Living snapshot for the next agent. The backlog is [issues.yml](issues.yml). Guardrails are the
`docs/guardrails` submodule.

## Delivery status

| Item | Status |
|------|--------|
| `SKW-001` Bootstrap | Done |
| `SKW-002` Accounts and teams | Done. `web/src/ui/account/`, `web/src/ui/team/` |
| `SKW-003` Vault and sharing | Done. `web/src/crypto/`, `web/src/vault/`, `web/src/ui/vault/` |
| `SKW-004` Season and races | Done. `web/src/ui/season/`, `web/src/ui/race/` |
| `SKW-005` Ranking and history | Done. `web/src/ui/scoring/`, `web/src/ui/history/` |
| `SKW-006` Enrollments and budget | Done. `web/src/ui/enrollment/` |
| `SKW-007` Results and statistics | Done. `web/src/ui/results/`, `web/src/ui/statistics/` |
| `SKW-008` Installable app and notices | Done. `web/pwa/`, `web/src/ui/notices/` |
| `SKW-009` Vault, key trust, and review findings | Done in 1.1.0. `web/src/vault/trust.ts`, `web/src/vault/teamKey.ts`, `web/src/vault/state.ts` |
| `SKW-010` Headers, scanner findings, and web pack gaps | Done in 1.1.0. `web/e2e/`, `web/nginx.conf`, `web/src/api/paging.ts` |
| `SKW-011` Local browser checks | Open: axe and installable-app checks in the local gate, unique test project and ports |
| `SKW-012` Dependabot git registry | Open |

## Commands / CI

`sh scripts/check-ci-local.sh` runs every gate. Only its last line, `check-ci-local passed`, means
success. `sh scripts/e2e.sh` runs only the browser tests, against the API release in `web/api.lock`.
`SKADI_API_IMAGE=skadi-api:local` tests another API, and `SHOTS=1` writes a picture of every page.

The browser tests run on every pull request: `ci.yml` calls `node-e2e` (Playwright, axe on the sign-in
pages, and the installable-app checks, which cost about 8 minutes) and `common-secret-leak`
(`scripts/e2e.sh --project=desktop race-day`, then a search of the database, the logs, and the mail for the
marked values in `web/e2e/people.ts`). `scripts/e2e.sh` runs the same stack locally. Both images are pinned by
digest, and `scripts/check-api-image.sh` fails when the API image is not the release of `web/api.lock`.
`scripts/run-ops-local.sh .github/workflows/ops.yml` runs the ops jobs from the pinned commondevops.

`web/api.lock` follows the lock format of the scaffold (`repository`, `tag`, and files with paths from the
repository root). `npm run contract -- check --release` and `-- update vX.Y.Z` run its script.

Pinned reusable workflows: `commondevops` v6.32.0, `containerdevops` 6.26.0, `nodedevops` 1.10.0.

## Conventions

- Text for people is Portuguese from Portugal. Code and docs are in English.
- Logic lives in `web/src/*.ts` and is tested alone. Pages are tested through `App` with `open` from
  `web/src/test/app.tsx`.
- Read with the queries of `useServices`, and write with `useAction`, which refreshes every query.
- Only `VaultProvider` changes the vault. Use `change` for edits: they run one after the other on the
  newest version.
- Decrypted data stays in the state of one page. Never put it in a query cache, storage, or a log.
- Nothing caches an answer of the API.
- Paged lists (races, ranking) are read to the end by `web/src/api/paging.ts`, which fails on a repeated cursor or after 20 pages instead of returning a short list. A read that gets a 503 with `Retry-After` is repeated twice at most (`web/src/api/retry.ts`, wait capped at 5 s); writes are never repeated.
- Key trust (protocol section 7 of skadi-api): `crypto/envelope.ts` (fingerprint, address check, key match),
  `vault/trust.ts`, `vault/teamKey.ts`, `vault/migrate.ts` (`people` for old vaults), `vault/state.ts`
  (`choose`, rollback rule), `vault/rebase.ts`. The vectors are `web/contract/vectors-v1.1.json`, pinned by `api.lock` (skadi-api v1.1.0). The audit-key handover (7.8) is not built.
- What the app keeps on the device (WEB-DATA-002): IndexedDB `skadi.vaults` (encrypted vault documents),
  localStorage (theme), Cache Storage `skadi-<version>` and `skadi-meta` (shell files, no API answer).
  Sign-out and account deletion lock the vault and clear the query and mutation caches.
- Browser tests import `test` from `web/e2e/fixtures.ts`. Pages from `person()` are watched too.

## Known pitfalls

- `ops` checks read the private guardrails repository with the Actions secret `GUARDRAILS_READ_TOKEN`.
  Dependabot runs cannot see it, so they use the Dependabot secret `DEPENDABOT_GITHUB_TOKEN`.
- The test runner needs Node 24. The gate uses the container.
- The Content-Security-Policy forbids blob workers, so the spreadsheet packages are imported from
  their `universal` and `universal-single-thread` entries.
- nginx does not know `.mjs`. Without the rule in `web/nginx.conf`, reading a PDF fails.
- No hosted job runs Gitleaks. The local gate runs it from the root with `.gitleaks.toml`.
- The Playwright image in `scripts/e2e.sh` must have the version of `@playwright/test`.
- BuildKit of Docker 28, which CI uses, gives a folder made by `COPY --chmod` the mode 0755. So the
  Dockerfile copies the folder above `/tmp`.
- nginx appends to `X-Forwarded-For`. The API counts from the right with `TRUSTED_PROXIES`.
- The mutation score runs from `mutation-node.yml` every Sunday as five `node-mutation` jobs (1.10.0): crypto, vault
  (content, log, and share), fields, tables (tables, resultList, and names), and rules (pricing, ranking, and
  enrollments). The command runner of Stryker has no per-test coverage, so every mutant runs the whole test command.
  Each job runs `npm run mutation:<group>`, which mutates that group and runs only `test:mutation:<group>`, the tests
  that reach it, and each group meets the floor of the pinned node profile on its own. Stryker counts a timeout as
  killed, so read the `# timeout` column: on 2026-12-23 the hosted vault job at concurrency 4 timed out 128 of 137
  mutants (a false 100%), so it runs at concurrency 2 with a 120-minute limit. `src/ui/vault/vault.test.tsx` runs
  Argon2id at the enforced minimum and takes 12 s, so only the vault group runs it. To run a group here like a hosted
  runner, use the full Node 24 image (the slim one has no `ps`) with `--cpus 4 --memory 16g`: `npm run
  mutation:<group>` in `web/`.
- The GHCR package skadi-api must let this repository pull it, or the hosted browser tests cannot start the stack.
- A GITHUB_TOKEN release raises no `release` event. `release.yml` therefore publishes the image, creates the
  release, and writes the digests in one run on the tag push, and `images.yml` no longer publishes.
- Prettier (`npm run format`) is the formatter and `format:check` is a gate. The commit that reformatted the tree is in `.git-blame-ignore-revs`.
- The CSP has `style-src 'self'`. Any inline style, including a `style` prop with a computed value, is blocked and fails the e2e fixture. Use classes.
- The service worker keeps the cache of the previous version (`skadi-meta` entry `/current`) until `clean()` runs after activation.
- pdfjs-dist 6 has no `isEvalSupported` option, so it cannot be turned off. The CSP allows `wasm-unsafe-eval` only.
- `@stryker-mutator/core` pins `minimatch ~10.2`, which has two advisories. `web/package.json` overrides it to 11.x under Stryker only (#49). Drop the override when Stryker moves to minimatch 11.
- Dependabot cannot clone the private submodules: no updates entry attaches a git registry, so security updates fail with "Cloning of submodule failed" (`SKW-012`). Until then, fix an advisory by hand.
- `scripts/e2e.sh` uses a fixed Compose project and fixed ports, so two local gates on one machine break each other's browser tests. Run one at a time until `SKW-011-T2`.
- The machine default `node` may be 22; the web tests need Node 24. The gate runs them in containers, but a direct `npm test` or Stryker run needs Node 24 first on `PATH`.

- The local gate moves `.cache` away while it checks ignore dates, because `commondevops` has its own.

## Suggested next work

- `SKW-011`: run the hosted axe and installable-app checks locally (CI-008, deviation of wave 2), and make the browser test stack unique per run.
- `SKW-012`: attach the git registry to every Dependabot entry.
- `SKW-013`: pass autocomplete to selects and give the gender field "sex" (WCAG 1.3.5).
- Move to TypeScript 7 when `openapi-typescript` and `typescript-eslint` accept it. Then remove its
  entry under `ignore` in `.github/dependabot.yml`.
- Move to a newer LTS of Node in one step: the gates, `web/Dockerfile`, `docker-compose.e2e.yml`, the
  workflow, and `@types/node`. Dependabot skips it until then.

## Recent history

- Wave 1 started on 2026-12-19 and ends with 1.0.0.
- Wave 2 (epics SKW-009 and SKW-010): key trust, headers, scanner, and the web guardrail pack. Released as 1.1.0 on 2026-12-23 with the skadi-api 1.1.0 contract (#47).
- The hosted signed-out axe step reads only the open forms: a signed-out visit to an unknown address goes to sign-in. The local gate does not run that step.
- #49 (after 1.1.0) overrides minimatch under Stryker for two advisories; no release, dev-only.
- 1.0.1 moves to Vite 8, ESLint 10, React Router 8, jsdom 31, and knip 6.

*Last updated: 2026-12-23 — SKW-013 (autocomplete on selects) in the backlog.*
