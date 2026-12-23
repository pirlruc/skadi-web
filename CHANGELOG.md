# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The app needs skadi-api 1.0.0 or later. The contract files are the ones of that release.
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
