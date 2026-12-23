# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- Closed minimatch advisories GHSA-c859-jr93-m5j4 and GHSA-g3hv-75wg-m249 by overriding minimatch to
  11.0.22 inside the mutation-testing tool (Stryker pins an affected 10.x). Only that copy moves; the
  other minimatch copies are unchanged.

## [1.1.0] - 2026-12-23

### Security

- Key trust: the app shows a fingerprint of each user key, derives the public key of a team key from
  the key that it opens and refuses a key that does not match, and checks the address of every
  shared envelope. Members are listed in the vault with the fingerprint that the reader compared.
  A key that changes is flagged before the app gives anybody access.
- A backup from the server replaces the stored vault only when it has the revision that the server
  reports and is newer. Otherwise the app says that the server went back in time.
- A save that meets a newer vault is rebased on the backup instead of failing.
- Sign-out and account deletion lock the vault and clear every cached answer, even if the call fails.
- The page policy has no inline styles, one tile host for images, and the opener and resource
  policies `same-origin`. nginx hides its version and limits a request body to 4 MiB.
- The map loads only after the reader presses "Mostrar mapa" (deviation WEB-DATA-001).
- Spreadsheet and PDF imports have limits on size, rows, unpacked size, and pages.
- A CSV or XLSX export no longer starts a cell with a formula after a leading space or newline.
- Exports of shared data ask for confirmation and name the lines and fields.
- Dependabot waits 7 days before it proposes a release. `secrets-sast` runs in `ops.yml`.

### Added

- Lists that the API pages (the races and the ranking) are read to the end, and a repeated cursor or more than
  20 pages is an error. A read is repeated after a 503 with `Retry-After`.
- Prettier (`npm run format:check` runs in CI), property tests with fast-check for the vault
  queue, the choice of vault copy, and the CSV round trip, and a test of the app entry.
- Browser tests: a 320 px width, WCAG 2.2 AA with every impact, a keyboard flow, a headers test
  for each kind of path, and a fixture that fails on a console error, a page error, or a lost request.
- Live regions announce messages and page changes, and focus moves to the content on a new page.
- The season view, the statistics measure, and the discover filters are kept in the address.
  A sign-in that expired returns to the page that the reader was on.
- Labels for the audit action `merged` and the notice kind `race_merged`. An unknown value is shown
  as text and does not break the page.
- Epics SKW-009 and SKW-010 in the backlog.

### Fixed

- The service worker keeps the previous version cache until the new one is ready.
- A line that two athletes claim in a result list is flagged as not certain.
- The reminder for a locked vault that expires is removed: it could not be kept without the data.

### Changed

- The app needs skadi-api 1.1.0 or later. The contract files, the generated client, and the vectors of
  protocol 1.1 are the ones of that release, and the browser tests run against its image.
- The hosted checks move to nodedevops 1.10.0, commondevops v6.31.0, and containerdevops 6.26.0. The
  coverage floors and the complexity limit come from the pinned guardrails profile.
- The browser tests run on every pull request: Playwright, accessibility of the sign-in pages, and the
  installable-app checks. A second job searches the database, the logs, and the mail for the marked
  values of the tests.
- The pinned contract and the generated client are checked by `common-client-contract`. The local
  copies, `scripts/check-leaks.py` and `web/scripts/contract.mjs`, are removed.
- A tag now publishes the signed image, creates the release, and writes the image digests in the notes in
  one run, so nobody has to publish the release again by hand.
- The license check of the release and of the dependency review also denies the licenses that
  GPL-3.0-only cannot use.
- `SECURITY.md` links the private advisory form and names the disclosure time.

### Added

- A scheduled mutation run, `mutation-node.yml`, with StrykerJS in the lockfile.
- Checks of the security headers of the page, the assets, and the service worker in the image smoke test.

## [1.0.1] - 2026-12-20

### Changed

- The app is built with Vite 8 and uses React Router 8 and openapi-fetch 0.17. Nothing changes for
  the people who use it.

## [1.0.0] - 2026-12-19

Needs skadi-api 0.1.0 or later.

### Added

- Accounts, teams, invitations, and roles, on phones and computers, in light and dark.
- A vault with the data for race registrations, encrypted on the device with a passphrase or a
  passkey. It can be exported to a file or kept as an encrypted copy on the server.
- Sharing of chosen fields for one race, at sign-up or after a question of the team, with a
  fingerprint of the team key, revocation, and a signed log of every access.
- The season, the race pages with prices, map, height profile, and news, sign-up, votes, shared cars
  and lodging, and ratings.
- A ranking of the coming races with its breakdown, sliders to try other weights, and own criteria.
- Enrollments for admins: steps, costs, opening shared data on the device, and export to CSV and XLSX.
- Import of past races and of result lists from CSV, XLSX, PDF, or pasted text. Files are read on the
  device, and only the rows of the team are sent.
- Statistics, a budget, notices, push messages without content, and a private calendar address.
- An installable app that starts without a connection and never caches private answers.
