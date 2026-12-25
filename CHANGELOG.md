# Changelog

## 1.0.2 (2026-12-25)

- `localhost:3000` and private addresses without a scheme are tried over http.
  They were tried over https, which a development server rarely has.
- An address in quotes or <angle brackets>, or with a slip in `https://`, is read.

## 1.0.1 (2026-12-24)

- No longer stops with `ERR_ASSERTION` when a redirect carries a large page and
  the host then closes the connection.
- `--timeout` covers the final page as well as its headers, so a server that
  stalls half way can no longer hang the check.

## 1.0.0 — 2026-09-29

Initial release.

- `redirect-chain-checker <url...>` / `--file urls.txt`: follows every hop
  manually so each status, Location and latency is shown.
- Findings: `chain` (2+ redirects, with the direct target spelled out),
  `loop`, `too-many-hops`, `https-to-http`, `http-to-https`,
  `temporary-redirect` (302/307), `meta-refresh` on the final page,
  `redirect-to-error`, `fetch-error`.
- `--fail-on` picks which findings set exit code 1 (default: everything
  except the two advisories `http-to-https` and `temporary-redirect`);
  `--json` for scripts.
