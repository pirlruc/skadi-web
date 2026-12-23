# skadi-web

Web app for running and trail running teams in Portugal, in Portuguese. A team ranks the coming
races, plans a season, and enrolls its athletes. It works on phones and can be installed.
[skadi-api](https://github.com/pirlruc/skadi-api) is the service behind it.

**Personal data:** names, identity numbers, and medical dates stay in a vault that is encrypted on
the athlete's device. An athlete shares chosen fields for one race and a limited time. Only the
admins of the team can open them, and only in their browser.

## Run it

You need Docker. The Compose file of
[skadi-api](https://github.com/pirlruc/skadi-api#run-it) starts the whole product.

The image of this repository serves the files on port 8080 and passes `/api/` to `http://api:8000`.
Mount another `api-upstream.conf` over `/etc/nginx/api-upstream.conf` to change that address.
The server adds the address of its caller to `X-Forwarded-For`. Set `TRUSTED_PROXIES` of the API to 1,
or to 2 with an HTTPS proxy in front, or all people share one limit for sign-in attempts.
Outside `localhost`, browsers allow encryption and installation only over HTTPS.

## Work on it

```sh
cd web && npm ci
npm run dev                          # http://127.0.0.1:5183, with the API on port 8010
npm test
cd .. && sh scripts/check-ci-local.sh   # every gate and the browser tests, before a push
```

`web/api.lock` names the release of the API that this version needs. `npm run contract -- check --release` compares the files with it, and needs `gh`. To move to another one:

```sh
cd web && npm run contract -- update v1.1.0 && npm run generate:api
```

The backlog is [docs/issues.yml](docs/issues.yml), and the notes for the next contributor are in
[docs/ai-agent-handoff.md](docs/ai-agent-handoff.md).

## What the encryption does not cover

A web app comes from its server each time it opens. Whoever controls that server could send changed
code, or a false team key. Athletes can compare the code of the team key with an admin, and the app
warns when the key changes.

The app lists each member of the vault with a fingerprint of the key, and the reader can mark the
fingerprint as compared. Until it is compared, the key is only trusted on first sight. A server
that is controlled by an attacker can still withhold or delay data, and can send changed code on the
next visit. A device that is already compromised is outside what the encryption protects.

Map tiles come from OpenStreetMap, which sees the address of the reader and the area of the map. The
map loads only after the reader presses "Mostrar mapa".

## License

GPL-3.0-only. See [LICENSE](LICENSE).
