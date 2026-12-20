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

## Commands / CI

`sh scripts/check-ci-local.sh` runs every gate. Only its last line, `check-ci-local passed`, means
success. `sh scripts/e2e.sh` runs only the browser tests, against the API release in `web/api.lock`.
`SKADI_API_IMAGE=skadi-api:local` tests another API, and `SHOTS=1` writes a picture of every page.

The browser tests run locally, not on GitHub, because they need about four minutes and the API image.
Run them before every pull request. They end with a search of the database, the logs, and the mail
for the marked values in `web/e2e/people.ts`.

Pinned reusable workflows: `commondevops` v6.20.1, `containerdevops` 6.17.1, `nodedevops` 1.4.0.

## Conventions

- Text for people is Portuguese from Portugal. Code and docs are in English.
- Logic lives in `web/src/*.ts` and is tested alone. Pages are tested through `App` with `open` from
  `web/src/test/app.tsx`.
- Read with the queries of `useServices`, and write with `useAction`, which refreshes every query.
- Only `VaultProvider` changes the vault. Use `change` for edits: they run one after the other on the
  newest version.
- Decrypted data stays in the state of one page. Never put it in a query cache, storage, or a log.
- Nothing caches an answer of the API.

## Known pitfalls

- `ops` checks read the private guardrails repository with the Actions secret `GUARDRAILS_READ_TOKEN`.
  Dependabot runs cannot see it, so they use the Dependabot secret `DEPENDABOT_GITHUB_TOKEN`.
- The test runner needs Node 24. The gate uses the container.
- The Content-Security-Policy forbids blob workers, so the spreadsheet packages are imported from
  their `universal` and `universal-single-thread` entries.
- nginx does not know `.mjs`. Without the rule in `web/nginx.conf`, reading a PDF fails.
- CI runs Gitleaks from `web/`, so `web/.gitleaks.toml` is a link to the file in the root.
- The Playwright image in `scripts/e2e.sh` must have the version of `@playwright/test`.
- BuildKit of Docker 28, which CI uses, gives a folder made by `COPY --chmod` the mode 0755. So the
  Dockerfile copies the folder above `/tmp`.
- nginx appends to `X-Forwarded-For`. The API counts from the right with `TRUSTED_PROXIES`.
- The mutation score has no hosted workflow. Run `npx @stryker-mutator/core@8.7.1 run` in `web/`, in the
  full Node 24 image, because the slim one has no `ps`. It takes about 90 minutes. The score was 89.5 on
  2026-12-20, and the limit is 70.

- The local gate moves `.cache` away while it checks ignore dates, because `commondevops` has its own.

## Suggested next work

- Move to TypeScript 7 when `openapi-typescript` and `typescript-eslint` accept it. Then remove its
  entry under `ignore` in `.github/dependabot.yml`.
- Move to a newer LTS of Node in one step: the gates, `web/Dockerfile`, `docker-compose.e2e.yml`, the
  workflow, and `@types/node`. Dependabot skips it until then.

## Recent history

- Wave 1 started on 2026-12-19 and ends with 1.0.0.
- 1.0.1 moves to Vite 8, ESLint 10, React Router 8, jsdom 31, and knip 6.

*Last updated: 2026-12-20.*
